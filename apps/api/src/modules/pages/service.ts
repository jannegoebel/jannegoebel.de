import { pageUploads } from "@jg/blocks/page";
import { type Block, blocksProperties, blocksUploads, pageContentSchema } from "@jg/blocks/schema";
import {
  dayOf,
  formatPath,
  LANGUAGES,
  type Language,
  type MissingField,
  missingFields,
  type PropertyDefinition,
  pruneValues,
  slugify,
  type SubpageMeta,
} from "@jg/content";
import { type ClientSession, type MongoClient, ObjectId } from "mongodb";
import { randomBytes } from "node:crypto";
import type { ErrorIssue } from "../../errors/app-error.ts";
import { CoreError } from "../../errors/core-errors.ts";
import type { CollectionsRepository } from "../collections/repository.ts";
import type { CollectionDocument } from "../collections/schemas.ts";
import type { SlugHistoryRepository } from "../slug-history/repository.ts";
import type { UploadsService } from "../uploads/service.ts";
import { type CleanupDependencies, removePage } from "./cleanup.ts";
import { PageError } from "./errors.ts";
import {
  type DraftInput,
  MAX_VERSIONS,
  type NewSubpage,
  type Page,
  type PageContent,
  type PageDocument,
  type PageState,
  type PageSummary,
  pageRefs,
  type Template,
  type TemplateDocument,
  type TemplateInput,
  templateRef,
  VERSION_CHANGES,
  type VersionChange,
  type VersionDocument,
  versionRef,
} from "./schemas.ts";

export type PagesDependencies = CleanupDependencies & {
  client: MongoClient;
  collections: CollectionsRepository;
  slugHistory: SlugHistoryRepository;
  uploads: Pick<UploadsService, "sync" | "dropRef">;
};

const EMPTY = { de: "", en: "" };

function parseId(id: string, error: Parameters<typeof PageError>[0]): ObjectId {
  if (!ObjectId.isValid(id)) throw PageError(error);
  return new ObjectId(id);
}

/** The same JSON whatever the order of keys, to tell a changed draft from a published one. */
function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b)))
      : item,
  );
}

const contentOf = ({ meta, blocks, properties }: PageContent): PageContent => ({
  meta,
  blocks,
  properties,
});

/**
 * What the website shows, as a draft can hold it: the published state keeps values of properties
 * that are gone or changed since, which no draft may have.
 */
function publishedContent(published: PageContent, definitions: PropertyDefinition[]): PageContent {
  return {
    ...contentOf(published),
    properties: pruneValues(published.properties, definitions),
  };
}

/** Which parts of a page differ between two versions of it. */
function changesBetween(before: PageContent, after: PageContent): VersionChange[] {
  const parts = ({ meta: { title, ...settings }, blocks, properties }: PageContent) => ({
    title,
    blocks,
    properties,
    settings,
  });
  const [old, now] = [parts(before), parts(after)];
  return VERSION_CHANGES.filter((part) => canonical(old[part]) !== canonical(now[part]));
}

function stateOf(page: PageDocument, definitions: PropertyDefinition[]): PageState {
  if (!page.published) return "draft";
  return canonical(page.draft) === canonical(publishedContent(page.published, definitions))
    ? "published"
    : "changed";
}

/** The schema a page's content has to fit: its kind's meta, the blocks, its collection's values. */
/** Fresh ids for the blocks of a template, so a page never shares them with another. */
function withNewIds(blocks: Block[]): Block[] {
  const id = () => randomBytes(9).toString("base64url");
  return blocks.map((block) =>
    block.type === "columns"
      ? {
          ...block,
          id: id(),
          columns: block.columns.map((column) => column.map((inner) => ({ ...inner, id: id() }))),
        }
      : { ...block, id: id() },
  );
}

function issueOf(field: MissingField): ErrorIssue {
  return { path: formatPath(field), code: field.reason };
}

export function createPagesService(dependencies: PagesDependencies) {
  const { client, pages, versions, templates, collections, slugHistory, uploads } = dependencies;

  async function transaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = client.startSession();
    try {
      return await session.withTransaction(() => work(session));
    } finally {
      await session.endSession();
    }
  }

  async function findPage(id: string, session?: ClientSession): Promise<PageDocument> {
    const page = await pages.findById(parseId(id, "page_not_found"), session);
    if (!page) throw PageError("page_not_found");
    return page;
  }

  /** A page's collection: deleting a collection deletes its pages, so it is always there. */
  async function collectionOf(collectionId: ObjectId): Promise<CollectionDocument> {
    return (await collections.findById(collectionId))!;
  }

  async function findMultiton(id: string): Promise<CollectionDocument> {
    const collection = ObjectId.isValid(id) ? await collections.findById(new ObjectId(id)) : null;
    if (!collection) throw CoreError("not_found");
    if (collection.type !== "multiton") throw PageError("collection_not_multiton");
    return collection;
  }

  /** Every field of the draft that keeps it from being published. */
  function missingOf(page: PageDocument, definitions: PropertyDefinition[]): MissingField[] {
    return missingFields(pageContentSchema(page.kind, definitions), page.draft);
  }

  /**
   * A draft as the page's kind and collection allow it: the right meta, values of known properties
   * only, and no property blocks on a singleton. On a subpage one may name a property that is gone:
   * it shows nothing, and must not keep the rest of the page from being saved.
   */
  function validDraft(page: PageDocument, content: PageContent, definitions: PropertyDefinition[]) {
    const parsed = pageContentSchema(page.kind, definitions).safeParse(content);
    if (!parsed.success) {
      throw CoreError("validation_failed", {
        issues: parsed.error.issues.map((issue) => ({
          path: ["content", ...issue.path].join("."),
          code: issue.code,
        })),
      });
    }
    if (page.kind === "singleton" && blocksProperties(parsed.data.blocks).length > 0) {
      throw PageError("property_not_found", {
        issues: [{ path: "content.blocks", code: "property_not_found" }],
      });
    }
    return parsed.data as PageContent;
  }

  /** Slugs of the other subpages of the collection, in their drafts and published states. */
  async function takenSlugs(
    page: PageDocument,
    which: "draft" | "published",
    session?: ClientSession,
  ) {
    const others = (await pages.listSubpages(page.collectionId, session)).filter(
      (other) => !other._id.equals(page._id),
    );
    const slugs = (content: PageContent | null) => (content?.meta as SubpageMeta | undefined)?.slug;
    return Object.fromEntries(
      LANGUAGES.map((language) => [
        language,
        new Set(
          others.flatMap((other) => {
            const list = [slugs(other.published)?.[language]];
            if (which === "draft") list.push(slugs(other.draft)?.[language]);
            return list.filter((slug): slug is string => Boolean(slug));
          }),
        ),
      ]),
    ) as Record<Language, Set<string>>;
  }

  async function checkSlugs(
    page: PageDocument,
    content: PageContent,
    which: "draft" | "published",
  ) {
    if (page.kind !== "subpage") return;
    const slug = (content.meta as SubpageMeta).slug;
    const taken = await takenSlugs(page, which);
    const clashes = LANGUAGES.filter(
      (language) => slug[language] && taken[language].has(slug[language]),
    );
    if (clashes.length > 0) {
      throw PageError("slug_taken", {
        issues: clashes.map((language) => ({
          path: `content.meta.slug.${language}`,
          code: "slug_taken",
        })),
      });
    }
  }

  async function toPage(page: PageDocument, collection?: CollectionDocument): Promise<Page> {
    const definitions = (collection ?? (await collectionOf(page.collectionId))).properties;
    const history = await slugHistory.listFor(page._id);
    return {
      id: page._id.toHexString(),
      collectionId: page.collectionId.toHexString(),
      kind: page.kind,
      state: stateOf(page, definitions),
      revision: page.revision,
      draft: page.draft,
      published: page.published && {
        ...contentOf(page.published),
        at: page.published.at.toISOString(),
      },
      firstPublishedAt: page.firstPublishedAt?.toISOString() ?? null,
      missing: missingOf(page, definitions).map((field) => ({
        ...field,
        path: field.path.join("."),
      })),
      previousSlugs: history.map((entry) => ({
        id: entry._id.toHexString(),
        language: entry.language,
        slug: entry.slug,
        createdAt: entry.createdAt.toISOString(),
      })),
      createdAt: page.createdAt.toISOString(),
      updatedAt: page.updatedAt.toISOString(),
    };
  }

  function toSummary(page: PageDocument, definitions: PropertyDefinition[]): PageSummary {
    const meta = page.draft.meta as SubpageMeta;
    const published = page.published?.meta as SubpageMeta | undefined;
    const day =
      published?.publishedAt ?? (page.firstPublishedAt ? dayOf(page.firstPublishedAt) : null);
    return {
      id: page._id.toHexString(),
      title: meta.title,
      slug: meta.slug,
      state: stateOf(page, definitions),
      properties: page.draft.properties,
      publishedAt: page.published ? day : null,
      order: page.order,
      updatedAt: page.updatedAt.toISOString(),
    };
  }

  function toTemplate(template: TemplateDocument): Template {
    return {
      id: template._id.toHexString(),
      collectionId: template.collectionId.toHexString(),
      name: template.name,
      blocks: template.blocks,
      createdAt: template.createdAt.toISOString(),
      updatedAt: template.updatedAt.toISOString(),
    };
  }

  /** A slug from the title that no other subpage of the collection has: `-2`, `-3` otherwise. */
  async function freeSlug(collectionId: ObjectId, title: SubpageMeta["title"]) {
    const subpages = await pages.listSubpages(collectionId);
    const used = (language: Language) =>
      new Set(
        subpages.flatMap((page) => [
          (page.draft.meta as SubpageMeta).slug[language],
          (page.published?.meta as SubpageMeta | undefined)?.slug[language],
        ]),
      );
    return Object.fromEntries(
      LANGUAGES.map((language) => {
        const base = slugify(title[language]) || "seite";
        const taken = used(language);
        let slug = base;
        for (let count = 2; taken.has(slug); count++) slug = `${base}-${count}`;
        return [language, slug];
      }),
    ) as SubpageMeta["slug"];
  }

  /** Old addresses of a published subpage whose slug changes: only while the website shows it. */
  async function recordSlugs(page: PageDocument, next: SubpageMeta, session: ClientSession) {
    const collection = await collections.findById(page.collectionId, session);
    const before = page.published?.meta as SubpageMeta | undefined;
    for (const language of LANGUAGES) {
      if (before && collection?.visible && before.slug[language] !== next.slug[language]) {
        await slugHistory.record(
          {
            kind: "page",
            scope: page.collectionId,
            language,
            slug: before.slug[language],
            target: page._id,
          },
          session,
        );
      }
      await slugHistory.release(
        { kind: "page", scope: page.collectionId, language, slug: next.slug[language] },
        session,
      );
    }
  }

  return {
    async get(id: string): Promise<Page> {
      return toPage(await findPage(id));
    },

    async listSubpages(collectionId: string): Promise<PageSummary[]> {
      const collection = await findMultiton(collectionId);
      return (await pages.listSubpages(collection._id)).map((page) =>
        toSummary(page, collection.properties),
      );
    },

    /** A new subpage at the end, with a free slug from its title, empty or from a template. */
    async createSubpage(collectionId: string, input: NewSubpage): Promise<Page> {
      const collection = await findMultiton(collectionId);
      let blocks: Block[] = [];
      if (input.template) {
        const template = ObjectId.isValid(input.template)
          ? await templates.find(new ObjectId(input.template))
          : null;
        if (!template?.collectionId.equals(collection._id)) throw PageError("template_not_found");
        blocks = withNewIds(template.blocks);
      }
      const subpages = await pages.listSubpages(collection._id);
      const now = new Date();
      const page: PageDocument = {
        _id: new ObjectId(),
        collectionId: collection._id,
        kind: "subpage",
        draft: {
          meta: {
            title: input.title,
            slug: await freeSlug(collection._id, input.title),
            teaser: EMPTY,
            seoTitle: EMPTY,
            seoDescription: EMPTY,
            cover: null,
            ogImage: null,
            publishedAt: null,
          },
          blocks,
          properties: {},
        },
        published: null,
        firstPublishedAt: null,
        revision: 0,
        order: Math.max(-1, ...subpages.map((each) => each.order)) + 1,
        createdAt: now,
        updatedAt: now,
      };
      await transaction(async (session) => {
        await pages.insert(page, session);
        await uploads.sync(pageRefs(page._id).draft, blocksUploads(blocks), { session });
      });
      return toPage(page, collection);
    },

    /**
     * Saves the draft if `revision` is still the latest; otherwise someone saved meanwhile and
     * `page_conflict` keeps this one from overwriting it. The uploads it uses are held.
     */
    async saveDraft(id: string, input: DraftInput): Promise<Page> {
      const page = await findPage(id);
      // First: an outdated draft may not fit the properties of today, and reloading is the answer.
      if (page.revision !== input.revision) throw PageError("page_conflict");
      const collection = await collectionOf(page.collectionId);
      const draft = validDraft(page, input.content, collection.properties);
      await checkSlugs(page, draft, "draft");
      await transaction(async (session) => {
        if (!(await pages.saveDraft(page._id, input.revision, draft, session))) {
          throw PageError("page_conflict");
        }
        await uploads.sync(pageRefs(page._id).draft, pageUploads(draft, collection.properties), {
          session,
        });
      });
      return toPage(await findPage(id), collection);
    },

    /**
     * Copies the draft to what the website shows and keeps it as a version; the 21st version goes,
     * with its hold on uploads. A draft that equals the published state makes no new version.
     * `revision` is the draft its editor shows: one saved elsewhere since is a `page_conflict`.
     */
    async publish(id: string, revision: number): Promise<{ page: Page; changed: boolean }> {
      const page = await findPage(id);
      if (page.revision !== revision) throw PageError("page_conflict");
      const collection = await collectionOf(page.collectionId);
      const missing = missingOf(page, collection.properties);
      if (missing.length > 0) throw PageError("page_incomplete", { issues: missing.map(issueOf) });
      if (stateOf(page, collection.properties) === "published")
        return { page: await toPage(page, collection), changed: false };
      await checkSlugs(page, page.draft, "published");

      const used = pageUploads(page.draft, collection.properties);
      await transaction(async (session) => {
        const now = new Date();
        if (page.kind === "subpage")
          await recordSlugs(page, page.draft.meta as SubpageMeta, session);
        const published = {
          published: { ...page.draft, at: now },
          firstPublishedAt: page.firstPublishedAt ?? now,
        };
        if (!(await pages.publish(page._id, revision, published, session))) {
          throw PageError("page_conflict");
        }
        await uploads.sync(pageRefs(page._id).published, used, { session });

        const latest = await versions.latest(page._id, session);
        const version: VersionDocument = {
          _id: new ObjectId(),
          pageId: page._id,
          number: (latest?.number ?? 0) + 1,
          content: page.draft,
          at: now,
        };
        await versions.insert(version, session);
        await uploads.sync(versionRef(version._id), used, { session });
        for (const old of await versions.beyond(page._id, MAX_VERSIONS, session)) {
          await uploads.dropRef(versionRef(old._id), { session });
          await versions.delete(old._id, session);
        }
      });
      return { page: await toPage(await findPage(id), collection), changed: true };
    },

    /** The draft back to what the website shows; `revision` as for `publish`. */
    async discard(id: string, revision: number): Promise<Page> {
      const page = await findPage(id);
      if (page.revision !== revision) throw PageError("page_conflict");
      if (!page.published) throw PageError("page_not_published");
      const collection = await collectionOf(page.collectionId);
      const draft = publishedContent(page.published, collection.properties);
      await transaction(async (session) => {
        if (!(await pages.saveDraft(page._id, revision, draft, session))) {
          throw PageError("page_conflict");
        }
        await uploads.sync(pageRefs(page._id).draft, pageUploads(draft, collection.properties), {
          session,
        });
      });
      return toPage(await findPage(id), collection);
    },

    /** The website stops showing a subpage; draft and versions stay. */
    async unpublish(id: string): Promise<Page> {
      const page = await findPage(id);
      if (page.kind === "singleton") throw PageError("page_is_singleton");
      if (!page.published) throw PageError("page_not_published");
      await transaction(async (session) => {
        await pages.update(page._id, { published: null }, session);
        await uploads.dropRef(pageRefs(page._id).published, { session });
      });
      return toPage(await findPage(id));
    },

    async delete(id: string): Promise<void> {
      const page = await findPage(id);
      if (page.kind === "singleton") throw PageError("page_is_singleton");
      await transaction((session) => removePage(dependencies, page, session));
    },

    async setOrder(collectionId: string, ids: string[]): Promise<PageSummary[]> {
      const collection = await findMultiton(collectionId);
      const subpages = await pages.listSubpages(collection._id);
      const known = new Set(subpages.map((page) => page._id.toHexString()));
      if (
        new Set(ids).size !== ids.length ||
        ids.length !== known.size ||
        !ids.every((id) => known.has(id))
      ) {
        throw PageError("pages_outdated");
      }
      await transaction(async (session) => {
        for (const [order, id] of ids.entries())
          await pages.setOrder(new ObjectId(id), order, session);
      });
      return (await pages.listSubpages(collection._id)).map((page) =>
        toSummary(page, collection.properties),
      );
    },

    async listVersions(id: string) {
      const page = await findPage(id);
      // Newest first: the one before a version comes after it in the list.
      return (await versions.list(page._id)).map((version, index, all) => {
        const before = all[index + 1];
        return {
          id: version._id.toHexString(),
          number: version.number,
          at: version.at.toISOString(),
          title: version.content.meta.title,
          blocks: version.content.blocks.length,
          changes: before ? changesBetween(before.content, version.content) : null,
        };
      });
    },

    async getVersion(id: string, versionId: string) {
      const page = await findPage(id);
      const version = await versions.find(parseId(versionId, "version_not_found"), page._id);
      if (!version) throw PageError("version_not_found");
      return {
        id: version._id.toHexString(),
        number: version.number,
        at: version.at.toISOString(),
        title: version.content.meta.title,
        content: version.content,
      };
    },

    /**
     * A version as the new draft; the website changes only with the next publication. Values of
     * properties that are gone since are left out, and the slug stays the draft's: the page must
     * not move back to an old address, which another one may have by now. An image the version uses
     * is held again, if it was released less than 7 days ago. `revision` as for `publish`.
     */
    async restore(id: string, versionId: string, revision: number): Promise<Page> {
      const page = await findPage(id);
      if (page.revision !== revision) throw PageError("page_conflict");
      const version = await versions.find(parseId(versionId, "version_not_found"), page._id);
      if (!version) throw PageError("version_not_found");
      const collection = await collectionOf(page.collectionId);
      const draft: PageContent = {
        ...version.content,
        meta:
          "slug" in page.draft.meta
            ? { ...version.content.meta, slug: page.draft.meta.slug }
            : version.content.meta,
        properties: pruneValues(version.content.properties, collection.properties),
      };
      await transaction(async (session) => {
        if (!(await pages.saveDraft(page._id, revision, draft, session))) {
          throw PageError("page_conflict");
        }
        await uploads.sync(pageRefs(page._id).draft, pageUploads(draft, collection.properties), {
          session,
        });
      });
      return toPage(await findPage(id), collection);
    },

    async removePreviousSlug(id: string, entryId: string): Promise<Page> {
      const page = await findPage(id);
      const removed = ObjectId.isValid(entryId)
        ? await slugHistory.remove(new ObjectId(entryId), page._id)
        : null;
      if (!removed) throw PageError("previous_slug_not_found");
      return toPage(page);
    },

    async listTemplates(collectionId: string): Promise<Template[]> {
      const collection = await findMultiton(collectionId);
      return (await templates.list(collection._id)).map(toTemplate);
    },

    async createTemplate(collectionId: string, input: TemplateInput): Promise<Template> {
      const collection = await findMultiton(collectionId);
      const now = new Date();
      const template: TemplateDocument = {
        _id: new ObjectId(),
        collectionId: collection._id,
        name: input.name,
        blocks: input.blocks,
        createdAt: now,
        updatedAt: now,
      };
      await transaction(async (session) => {
        await templates.insert(template, session);
        await uploads.sync(templateRef(template._id), blocksUploads(input.blocks), { session });
      });
      return toTemplate(template);
    },

    async updateTemplate(id: string, input: TemplateInput): Promise<Template> {
      const template = await findTemplate(id);
      const updated = await transaction(async (session) => {
        await uploads.sync(templateRef(template._id), blocksUploads(input.blocks), { session });
        return templates.update(template._id, input, session);
      });
      return toTemplate(updated!);
    },

    async deleteTemplate(id: string): Promise<void> {
      const template = await findTemplate(id);
      await transaction(async (session) => {
        await uploads.dropRef(templateRef(template._id), { session });
        await templates.delete(template._id, session);
      });
    },
  };

  async function findTemplate(id: string): Promise<TemplateDocument> {
    const template = await templates.find(parseId(id, "template_not_found"));
    if (!template) throw PageError("template_not_found");
    return template;
  }
}

export type PagesService = ReturnType<typeof createPagesService>;
