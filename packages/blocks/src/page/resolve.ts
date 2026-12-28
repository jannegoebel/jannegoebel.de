/**
 * A page as the website shows it, from its stored content: the API resolves what is published or
 * drafted, the dashboard's preview the draft in memory. No React, no fetching.
 */
import {
  cardImageOf,
  createAnchors,
  dayOf,
  displayProperty,
  type Language,
  type ListSettings,
  metaUploads,
  type PropertyDefinition,
  type PropertyDisplay,
  propertyUploads,
  type ResolvedImage,
  type SingletonMeta,
  type SubpageMeta,
} from "@jg/content";
import { type Block, blocksUploads, type ResolvedBlock, resolveBlocks } from "../schema.ts";

/** What a page stores, in its draft, its published state and its versions alike. */
export type StoredPage = {
  meta: SingletonMeta | SubpageMeta;
  blocks: Block[];
  properties: Record<string, unknown>;
};

export type PageContext<Image extends ResolvedImage = ResolvedImage> = {
  kind: "singleton" | "subpage";
  language: Language;
  /** The page's uploads (`pageUploads`), by id; one missing here is left out. */
  images: Record<string, Image>;
  /** The website, to tell own links from others. */
  siteUrl: string;
  /** Its collection's properties, and which of them the head shows; none for a singleton. */
  properties: PropertyDefinition[];
  listSettings: Pick<ListSettings, "cardProperties" | "cardImage"> | null;
};

export type ShownProperty = { id: string; name: string; display: PropertyDisplay };

export type ResolvedPageContent<Image extends ResolvedImage = ResolvedImage> = {
  title: string;
  teaser: string | null;
  cover: Image | null;
  /** The card image property's value, beside the title; subpages only. */
  logo: Image | null;
  /** The card properties with a value, and the link of a status (`headProperties`); subpages only. */
  properties: ShownProperty[];
  blocks: ResolvedBlock[];
  seo: { title: string; description: string | null; image: Image | null };
};

/** Every upload a page refers to, each once. */
export function pageUploads(
  { meta, blocks, properties }: StoredPage,
  definitions: PropertyDefinition[],
): string[] {
  return [
    ...new Set([
      ...metaUploads(meta),
      ...blocksUploads(blocks),
      ...propertyUploads(properties, definitions),
    ]),
  ];
}

/** The day a subpage carries: its own, else that of its first publishing, else today. */
export const subpageDay = (
  meta: Pick<SubpageMeta, "publishedAt">,
  firstPublishedAt: Date | null,
): string => meta.publishedAt ?? dayOf(firstPublishedAt ?? new Date());

/** The properties `ids` names that have a value to show, in that order. */
export function shownProperties(
  ids: string[],
  definitions: PropertyDefinition[],
  values: Record<string, unknown>,
  language: Language,
): ShownProperty[] {
  return ids.flatMap((id) => {
    const definition = definitions.find((property) => property.id === id);
    const display = definition && displayProperty(definition, values[id], language);
    return display ? [{ id, name: definition.name[language], display }] : [];
  });
}

/**
 * What the head of a subpage shows: the card properties. A status there links the project's
 * address, so the collection's first URL comes along unless a card property is one already. The
 * setting speaks of cards, which cannot show a link.
 */
function headProperties(
  ids: string[],
  definitions: PropertyDefinition[],
  values: Record<string, unknown>,
  language: Language,
): ShownProperty[] {
  const shown = shownProperties(ids, definitions, values, language);
  const urls = definitions.filter(({ type }) => type === "url").map(({ id }) => id);
  const status = shown.some(({ display }) => display.kind === "status");
  if (!status || urls.some((id) => ids.includes(id))) return shown;
  return [...shown, ...shownProperties(urls.slice(0, 1), definitions, values, language)];
}

/** A page's content in one language with nothing left to look up, for `PageView`. */
export function resolvePageContent<Image extends ResolvedImage>(
  content: StoredPage,
  { kind, language, images, siteUrl, properties, listSettings }: PageContext<Image>,
): ResolvedPageContent<Image> {
  const imageOf = (id: unknown) => (typeof id === "string" && images[id]) || null;
  const subpage = kind === "subpage" ? (content.meta as SubpageMeta) : null;
  const title = content.meta.title[language];
  const teaser = subpage?.teaser[language] || null;
  const cover = imageOf(subpage?.cover);
  const values = content.properties;
  const cardImage = cardImageOf(listSettings, properties);
  return {
    title,
    teaser,
    cover,
    logo: subpage && cardImage ? imageOf(values[cardImage]) : null,
    properties:
      subpage && listSettings
        ? headProperties(listSettings.cardProperties, properties, values, language)
        : [],
    blocks: resolveBlocks(content.blocks, {
      language,
      images,
      anchors: createAnchors(language),
      siteUrl,
      ...(subpage && { properties: { definitions: properties, values } }),
    }),
    seo: {
      title: content.meta.seoTitle[language] || title,
      description: content.meta.seoDescription[language] || teaser,
      image: imageOf(content.meta.ogImage) ?? cover,
    },
  };
}
