import { type Block, resolveBlocks, blocksUploads } from "@jg/blocks/schema";
import {
  createAnchors,
  displayProperty,
  type Language,
  type ListSettings,
  markdownUploads,
  metaUploads,
  pathOf,
  type PropertyDefinition,
  propertyUploads,
  pruneValues,
  renderMarkdown,
  type SubpageMeta,
} from "@jg/content";
import type { CollectionsRepository } from "../collections/repository.ts";
import type { CollectionDocument } from "../collections/schemas.ts";
import type { NavigationService } from "../navigation/service.ts";
import { dayOf } from "../pages/day.ts";
import type { PagesRepository } from "../pages/repository.ts";
import type { PageContent, PageDocument } from "../pages/schemas.ts";
import type { SlugHistoryRepository } from "../slug-history/repository.ts";
import type { UploadsService } from "../uploads/service.ts";
import type { PublicImage } from "../../schemas/image.ts";
import type {
  Card,
  OverviewFilter,
  Resolved,
  ResolvedPage,
  ResolveQuery,
  Sitemap,
} from "./schemas.ts";

export type WebsiteDependencies = {
  collections: CollectionsRepository;
  pages: PagesRepository;
  slugHistory: SlugHistoryRepository;
  uploads: Pick<UploadsService, "images">;
  navigation: Pick<NavigationService, "public">;
  /** `WEBSITE_URL`, to tell own links in Markdown from others. */
  siteUrl: string;
};

export type ResolveOptions = ResolveQuery & {
  /** Draft mode: drafts of every page, hidden collections and subpages never published. */
  preview: { expiresAt: Date } | null;
};

/** A subpage as the website sees it: the content shown, and the day it carries. */
type Shown = { page: PageDocument; content: PageContent; day: string };

type Images = Map<string, PublicImage>;

const latest = (dates: Date[]) => new Date(Math.max(...dates.map((date) => date.getTime())));

/** `/en/projects/personal-v2` → English, `["projects", "personal-v2"]`. */
function parsePath(path: string): { language: Language; segments: string[] } {
  const segments = path.split("/").filter(Boolean);
  return segments[0] === "en"
    ? { language: "en", segments: segments.slice(1) }
    : { language: "de", segments };
}

/** Subpages in the overview's order; values that are missing come last either way. */
function sortShown(shown: Shown[], settings: ListSettings, definitions: PropertyDefinition[]) {
  const { sort } = settings;
  const byDay = (a: Shown, b: Shown) => b.day.localeCompare(a.day) || a.page.order - b.page.order;
  if (sort.by === "manual") return shown.toSorted((a, b) => a.page.order - b.page.order);
  const sign = sort.direction === "asc" ? 1 : -1;
  if (sort.by === "date") {
    return shown.toSorted(
      (a, b) => sign * a.day.localeCompare(b.day) || a.page.order - b.page.order,
    );
  }
  // List settings only ever name a select, date or number property that exists.
  const definition = definitions.find(({ id }) => id === sort.property)!;
  const keyOf = ({ content }: Shown): number | string | null => {
    const value = content.properties[definition.id];
    if (value === undefined || value === null) return null;
    if (definition.type === "select") {
      // One that exists: `shownSubpages` left out the values of deleted options.
      return definition.options.findIndex(({ id }) => id === value);
    }
    return value as number | string;
  };
  return shown.toSorted((a, b) => {
    const [first, second] = [keyOf(a), keyOf(b)];
    if (first === second) return byDay(a, b);
    if (first === null) return 1;
    if (second === null) return -1;
    return sign * (first < second ? -1 : 1);
  });
}

export function createWebsiteService({
  collections,
  pages,
  slugHistory,
  uploads,
  navigation,
  siteUrl,
}: WebsiteDependencies) {
  async function imagesOf(ids: string[]): Promise<Images> {
    const found = await uploads.images(ids);
    return new Map(
      [...found].map(([id, { id: _id, ...image }]) => [id, image] satisfies [string, PublicImage]),
    );
  }

  const imageOf = (images: Images, id: unknown) =>
    (typeof id === "string" && images.get(id)) || null;

  /** The card properties with a value, in the order the list settings give them. */
  function cardProperties(
    collection: CollectionDocument,
    content: PageContent,
    language: Language,
  ) {
    // Only subpages have card properties, and their multiton always has list settings.
    const ids = collection.listSettings!.cardProperties;
    return ids.flatMap((id) => {
      const definition = collection.properties.find((property) => property.id === id);
      const display = definition && displayProperty(definition, content.properties[id], language);
      return display ? [{ id, name: definition.name[language], display }] : [];
    });
  }

  function uploadsOf(content: PageContent, definitions: PropertyDefinition[]) {
    return [
      ...metaUploads(content.meta),
      ...blocksUploads(content.blocks as Block[]),
      ...propertyUploads(content.properties, definitions),
    ];
  }

  async function resolvePage(
    collection: CollectionDocument,
    { page, content, day }: { page: PageDocument; content: PageContent; day: string | null },
    language: Language,
    preview: boolean,
  ): Promise<ResolvedPage> {
    const subpage = page.kind === "subpage";
    const definitions = collection.properties;
    const images = await imagesOf(uploadsOf(content, definitions));
    const meta = content.meta as SubpageMeta;
    const teaser = (subpage && meta.teaser[language]) || null;
    const cover = subpage ? imageOf(images, meta.cover) : null;
    const cardImage = collection.listSettings?.cardImage;
    return {
      id: page._id.toHexString(),
      title: meta.title[language],
      teaser,
      cover,
      logo: subpage && cardImage ? imageOf(images, content.properties[cardImage]) : null,
      date: day,
      modifiedAt: (preview ? page.updatedAt : page.published!.at).toISOString(),
      properties: subpage ? cardProperties(collection, content, language) : [],
      blocks: resolveBlocks(content.blocks, {
        language,
        images: Object.fromEntries(images),
        anchors: createAnchors(language),
        siteUrl,
        ...(subpage && { properties: { definitions, values: content.properties } }),
      }),
      seo: {
        title: meta.seoTitle[language] || meta.title[language],
        description: meta.seoDescription[language] || teaser,
        image: imageOf(images, meta.ogImage) ?? cover,
      },
    };
  }

  /**
   * The published subpages, or in draft mode every one with a slug in this language. A published
   * state keeps the values it had, so they are fitted to the definitions of today.
   */
  async function shownSubpages(
    collection: CollectionDocument,
    language: Language,
    preview: boolean,
  ): Promise<Shown[]> {
    const today = dayOf(new Date());
    return (await pages.listSubpages(collection._id)).flatMap((page) => {
      const content = preview ? page.draft : page.published;
      if (!content || !(content.meta as SubpageMeta).slug[language]) return [];
      const day =
        (content.meta as SubpageMeta).publishedAt ??
        (page.firstPublishedAt ? dayOf(page.firstPublishedAt) : today);
      const properties = pruneValues(content.properties, collection.properties);
      return [{ page, content: { ...content, properties }, day }];
    });
  }

  async function overview(
    collection: CollectionDocument,
    shown: Shown[],
    language: Language,
    filter: string | undefined,
  ) {
    // A multiton always has list settings.
    const settings = collection.listSettings!;
    const definitions = collection.properties;
    let list = sortShown(shown, settings, definitions);

    let overviewFilter: OverviewFilter | null = null;
    const filterBy = definitions.find(({ id }) => id === settings.filter);
    if (filterBy?.type === "select") {
      const used = new Set(list.map(({ content }) => content.properties[filterBy.id]));
      overviewFilter = {
        name: filterBy.name[language],
        options: filterBy.options
          .filter(({ id }) => used.has(id))
          .map(({ id, label, color }) => ({ id, label: label[language], color })),
        active: filter ?? null,
      };
      if (filter) list = list.filter(({ content }) => content.properties[filterBy.id] === filter);
    }

    // A multiton always has a description, empty at first.
    const description = collection.description![language];
    const images = await imagesOf([
      ...markdownUploads(description),
      ...list.flatMap(({ content }) => uploadsOf(content, definitions)),
    ]);
    const cardImage = settings.cardImage;
    const subpages: Card[] = list.map(({ page, content, day }) => {
      const meta = content.meta as SubpageMeta;
      const cover = imageOf(images, meta.cover);
      const logo = cardImage ? imageOf(images, content.properties[cardImage]) : null;
      return {
        id: page._id.toHexString(),
        title: meta.title[language],
        teaser: meta.teaser[language] || null,
        path: pathOf(language, collection.slug[language], meta.slug[language]),
        image: logo ?? cover,
        cover,
        logo,
        date: day,
        properties: cardProperties(collection, content, language),
      };
    });
    return {
      description: description.trim()
        ? renderMarkdown(description, { language, images: Object.fromEntries(images), siteUrl })
        : null,
      filter: overviewFilter,
      subpages,
    };
  }

  /**
   * The collection a first segment names: by its slug now, else by an old one (`moved`). Hidden
   * collections exist only in draft mode.
   */
  async function findCollection(language: Language, slug: string, preview: boolean) {
    let collection = await collections.findBySlug(language, slug);
    let moved = false;
    if (!collection) {
      const entry = await slugHistory.find({ kind: "collection", scope: null, language, slug });
      collection = entry && (await collections.findById(entry.target));
      moved = true;
    }
    return collection && (collection.visible || preview) ? { collection, moved } : null;
  }

  return {
    /**
     * What the website shows at a path. Current slugs come first, then old ones, which redirect
     * straight to where the page is now: an old collection slug moves its subpages as well.
     */
    async resolve({ path, filter, preview }: ResolveOptions): Promise<Resolved> {
      const { language, segments } = parsePath(path);
      const draft = preview !== null;
      const common = {
        language,
        navigation: await navigation.public(),
        preview: preview && { expiresAt: preview.expiresAt.toISOString() },
      };
      const notFound: Resolved = { kind: "not_found", ...common };
      const redirect = (location: string): Resolved => ({ kind: "redirect", location });

      const [collectionSlug, pageSlug] = segments;
      if (segments.length === 0 || segments.length > 2) return notFound;
      const found = await findCollection(language, collectionSlug!, draft);
      if (!found) return notFound;
      const { collection, moved } = found;
      const collectionPaths = {
        de: pathOf("de", collection.slug.de),
        en: pathOf("en", collection.slug.en),
      };
      const resolvedCollection = {
        key: collection.key,
        label: collection.label[language],
        path: collectionPaths[language],
      };

      if (collection.type === "singleton") {
        // A singleton always has its page.
        const page = (await pages.findSingleton(collection._id))!;
        const content = draft ? page.draft : page.published;
        if (pageSlug !== undefined || !content) return notFound;
        if (moved) return redirect(collectionPaths[language]);
        return {
          kind: "singleton",
          ...common,
          alternates: collectionPaths,
          collection: resolvedCollection,
          page: await resolvePage(collection, { page, content, day: null }, language, draft),
        };
      }

      const shown = await shownSubpages(collection, language, draft);
      if (pageSlug === undefined) {
        if (moved) return redirect(collectionPaths[language]);
        const { description, ...list } = await overview(collection, shown, language, filter);
        return {
          kind: "overview",
          ...common,
          alternates: collectionPaths,
          collection: { ...resolvedCollection, description },
          ...list,
        };
      }

      const slugOf = ({ content }: Shown) => (content.meta as SubpageMeta).slug;
      let match = shown.find((item) => slugOf(item)[language] === pageSlug);
      if (!match) {
        const entry = await slugHistory.find({
          kind: "page",
          scope: collection._id,
          language,
          slug: pageSlug,
        });
        match = entry ? shown.find((item) => item.page._id.equals(entry.target)) : undefined;
        if (!match) return notFound;
        return redirect(pathOf(language, collection.slug[language], slugOf(match)[language]));
      }
      if (moved) return redirect(pathOf(language, collection.slug[language], pageSlug));
      const slug = slugOf(match);
      return {
        kind: "subpage",
        ...common,
        alternates: {
          de: pathOf("de", collection.slug.de, slug.de),
          en: pathOf("en", collection.slug.en, slug.en),
        },
        collection: resolvedCollection,
        page: await resolvePage(collection, match, language, draft),
      };
    },

    /** Every published page of the visible collections, with when it last changed. */
    async sitemap(): Promise<Sitemap> {
      const entries: Sitemap["entries"] = [];
      for (const collection of await collections.list()) {
        if (!collection.visible) continue;
        const alternates = {
          de: pathOf("de", collection.slug.de),
          en: pathOf("en", collection.slug.en),
        };
        if (collection.type === "singleton") {
          const page = await pages.findSingleton(collection._id);
          if (!page?.published) continue;
          const lastModifiedAt = latest([page.published.at, collection.updatedAt]).toISOString();
          entries.push({ alternates, lastModifiedAt });
          continue;
        }
        const published = (await pages.listSubpages(collection._id)).filter(
          (page) => page.published,
        );
        const dates = published.map((page) => page.published!.at);
        entries.push({
          alternates,
          lastModifiedAt: latest([collection.updatedAt, ...dates]).toISOString(),
        });
        for (const page of published) {
          const { slug } = page.published!.meta as SubpageMeta;
          entries.push({
            alternates: {
              de: pathOf("de", collection.slug.de, slug.de),
              en: pathOf("en", collection.slug.en, slug.en),
            },
            lastModifiedAt: page.published!.at.toISOString(),
          });
        }
      }
      return { entries };
    },
  };
}

export type WebsiteService = ReturnType<typeof createWebsiteService>;
