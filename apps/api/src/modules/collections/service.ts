import {
  DEFAULT_LIST_SETTINGS,
  formatPath,
  LANGUAGES,
  type Language,
  type ListSettings,
  listSettingsProblems,
  localizedMarkdown,
  markdownUploads,
  missingFields,
  type MissingField,
  type PropertyDefinition,
  PropertyDefinitionsSchema,
  pruneListSettings,
  slugConflict,
  slugify,
  CollectionKeySchema,
} from "@jg/content";
import { type ClientSession, type MongoClient, MongoServerError, ObjectId } from "mongodb";
import type { ErrorIssue } from "../../errors/app-error.ts";
import { CoreError } from "../../errors/core-errors.ts";
import { removeCollectionContent } from "../pages/cleanup.ts";
import type {
  PagesRepository,
  TemplatesRepository,
  VersionsRepository,
} from "../pages/repository.ts";
import type { PageDocument } from "../pages/schemas.ts";
import type { SlugHistoryRepository } from "../slug-history/repository.ts";
import type { UploadsService } from "../uploads/service.ts";
import { CollectionError } from "./errors.ts";
import type { CollectionsRepository } from "./repository.ts";
import {
  type Collection,
  type CollectionChanges,
  type CollectionDocument,
  collectionRef,
  KEY_INDEX,
  type NewCollection,
  SLUG_INDEX,
} from "./schemas.ts";

const DUPLICATE_KEY = 11000;
const EMPTY = { de: "", en: "" };

export type CollectionsDependencies = {
  client: MongoClient;
  collections: CollectionsRepository;
  pages: PagesRepository;
  versions: VersionsRepository;
  templates: TemplatesRepository;
  slugHistory: SlugHistoryRepository;
  uploads: Pick<UploadsService, "sync" | "dropRef">;
};

function parseId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) throw CollectionError("collection_not_found");
  return new ObjectId(id);
}

/** Settings apply at once: a text in one language only, or a required one missing, is refused. */
function requireComplete(issues: ErrorIssue[]) {
  if (issues.length > 0) throw CollectionError("collection_incomplete", { issues });
}

/** How the dashboard learns why a field keeps the settings from being saved. */
const ISSUE_CODES = {
  translation: "translation_missing",
  required: "required",
  image_alt: "image_alt_missing",
} as const satisfies Record<MissingField["reason"], string>;

function completenessIssues(
  prefix: string,
  schema: Parameters<typeof missingFields>[0],
  value: unknown,
) {
  return missingFields(schema, value).map((field) => ({
    path: `${prefix}.${formatPath(field)}`,
    code: ISSUE_CODES[field.reason],
  }));
}

const DescriptionSchema = localizedMarkdown();

/** A slug taken in a language: by the website, a module tab or another collection. */
function slugTaken(languages: Language[], cause?: unknown) {
  return CollectionError("slug_taken", {
    cause,
    issues: languages.map((language) => ({ path: `slug.${language}`, code: "slug_taken" })),
  });
}

export function createCollectionsService(dependencies: CollectionsDependencies) {
  const { client, collections, pages, slugHistory, uploads } = dependencies;
  async function transaction<T>(work: (session: ClientSession) => Promise<T>): Promise<T> {
    const session = client.startSession();
    try {
      return await session.withTransaction(() => work(session));
    } finally {
      await session.endSession();
    }
  }

  async function find(id: string, session?: ClientSession): Promise<CollectionDocument> {
    const document = await collections.findById(parseId(id), session);
    if (!document) throw CollectionError("collection_not_found");
    return document;
  }

  function requireMultiton(document: CollectionDocument) {
    if (document.type !== "multiton") throw CollectionError("collection_not_multiton");
  }

  /** Clashes with what the code owns; other collections are left to the unique indexes. */
  function checkSlugs(slug: CollectionDocument["slug"]) {
    const taken = LANGUAGES.filter((language) => slugConflict(slug[language], language));
    if (taken.length > 0) throw slugTaken(taken);
  }

  /** Turns a clash in a unique index into the error the dashboard shows at the field. */
  function duplicateError(error: unknown): unknown {
    if (!(error instanceof MongoServerError) || error.code !== DUPLICATE_KEY) return error;
    if (error.message.includes(KEY_INDEX)) {
      return CollectionError("collection_key_taken", {
        cause: error,
        issues: [{ path: "key", code: "collection_key_taken" }],
      });
    }
    // The other unique indexes are the slugs'.
    return slugTaken(
      LANGUAGES.filter((language) => error.message.includes(SLUG_INDEX[language])),
      error,
    );
  }

  /** The new owner of an address wins over an old entry that still points elsewhere. */
  async function claimSlugs(slug: CollectionDocument["slug"], session: ClientSession) {
    for (const language of LANGUAGES) {
      await slugHistory.release(
        { kind: "collection", scope: null, language, slug: slug[language] },
        session,
      );
    }
  }

  /** The website shows the collection: so its old address has to keep working. */
  async function isReachable(document: CollectionDocument, session: ClientSession) {
    if (!document.visible) return false;
    if (document.type === "multiton") return true;
    return Boolean((await pages.findSingleton(document._id, session))?.published);
  }

  /** `counts`: the subpages of every collection, when a whole list is built. */
  async function toCollection(document: CollectionDocument, counts?: Map<string, number>) {
    const subpages = () =>
      counts ? (counts.get(document._id.toHexString()) ?? 0) : pages.countSubpages(document._id);
    const [singleton, subpageCount, history] = await Promise.all([
      document.type === "singleton" ? pages.findSingleton(document._id) : null,
      document.type === "multiton" ? subpages() : 0,
      slugHistory.listFor(document._id),
    ]);
    return toDto(document, { pageId: singleton?._id ?? null, subpageCount, history });
  }

  function toDto(
    document: CollectionDocument,
    extra: {
      pageId: ObjectId | null;
      subpageCount: number;
      history: Awaited<ReturnType<SlugHistoryRepository["listFor"]>>;
    },
  ): Collection {
    return {
      id: document._id.toHexString(),
      key: document.key,
      type: document.type,
      label: document.label,
      slug: document.slug,
      visible: document.visible,
      description: document.description,
      properties: document.properties,
      listSettings: document.listSettings,
      pageId: extra.pageId?.toHexString() ?? null,
      subpageCount: extra.subpageCount,
      previousSlugs: extra.history.map((entry) => ({
        id: entry._id.toHexString(),
        language: entry.language,
        slug: entry.slug,
        createdAt: entry.createdAt.toISOString(),
      })),
      createdAt: document.createdAt.toISOString(),
      updatedAt: document.updatedAt.toISOString(),
    };
  }

  return {
    async list(): Promise<Collection[]> {
      const [documents, counts] = await Promise.all([
        collections.list(),
        pages.countSubpagesByCollection(),
      ]);
      return Promise.all(documents.map((document) => toCollection(document, counts)));
    },

    async get(id: string): Promise<Collection> {
      return toCollection(await find(id));
    },

    /**
     * A new collection, hidden until it is shown. A singleton gets its page at once: the tab
     * opens it, so there is never a singleton without one.
     */
    async create(input: NewCollection): Promise<Collection> {
      checkSlugs(input.slug);
      const key = input.key ?? slugify(input.label.de);
      if (!CollectionKeySchema.safeParse(key).success) {
        // The label made no usable key, e.g. one that starts with a digit: it has to be given.
        throw CoreError("validation_failed", { issues: [{ path: "key", code: "key_invalid" }] });
      }
      const now = new Date();
      const document: CollectionDocument = {
        _id: new ObjectId(),
        key,
        type: input.type,
        label: input.label,
        slug: input.slug,
        visible: false,
        description: input.type === "multiton" ? EMPTY : null,
        properties: [],
        listSettings: input.type === "multiton" ? DEFAULT_LIST_SETTINGS : null,
        createdAt: now,
        updatedAt: now,
      };
      try {
        await transaction(async (session) => {
          await collections.insert(document, session);
          await claimSlugs(document.slug, session);
          if (document.type === "singleton") {
            await pages.insert(singletonPage(document, now), session);
          }
        });
      } catch (error) {
        throw duplicateError(error);
      }
      return toCollection(document);
    },

    /**
     * Label, slug, visibility and description. A slug that changes while the website shows the
     * collection is kept as an old address, per language.
     */
    async update(id: string, changes: CollectionChanges): Promise<Collection> {
      const before = await find(id);
      if (changes.description !== undefined) {
        requireMultiton(before);
        requireComplete(completenessIssues("description", DescriptionSchema, changes.description));
      }
      if (changes.slug) checkSlugs(changes.slug);
      let after: CollectionDocument | null;
      try {
        after = await transaction(async (session) => {
          if (changes.slug) {
            const changed = LANGUAGES.filter(
              (language) => changes.slug![language] !== before.slug[language],
            );
            if (changed.length > 0 && (await isReachable(before, session))) {
              for (const language of changed) {
                await slugHistory.record(
                  {
                    kind: "collection",
                    scope: null,
                    language,
                    slug: before.slug[language],
                    target: before._id,
                  },
                  session,
                );
              }
            }
            await claimSlugs(changes.slug, session);
          }
          if (changes.description) {
            const { de, en } = changes.description;
            await uploads.sync(
              collectionRef(before._id),
              [...markdownUploads(de), ...markdownUploads(en)],
              { session },
            );
          }
          // Only what was sent; an absent field stays as it is.
          const set = Object.fromEntries(
            Object.entries(changes).filter(([, value]) => value !== undefined),
          );
          return collections.update(before._id, set, session);
        });
      } catch (error) {
        throw duplicateError(error);
      }
      return toCollection(after!);
    },

    /**
     * The properties of a multiton, in their order. Types never change; values of deleted
     * properties and options leave the drafts, and list settings forget them.
     */
    async setProperties(id: string, properties: PropertyDefinition[]): Promise<Collection> {
      const before = await find(id);
      requireMultiton(before);
      const types = new Map(before.properties.map((property) => [property.id, property.type]));
      const changed = properties.filter(
        (property) => types.has(property.id) && types.get(property.id) !== property.type,
      );
      if (changed.length > 0) {
        throw CollectionError("property_type_changed", {
          issues: changed.map((property) => ({
            path: `properties.${properties.indexOf(property)}.type`,
            code: "property_type_changed",
          })),
        });
      }
      requireComplete(completenessIssues("properties", PropertyDefinitionsSchema, properties));
      const listSettings = pruneListSettings(
        // A multiton always has them.
        before.listSettings!,
        properties,
      );
      const after = await transaction(async (session) => {
        await pages.pruneDraftProperties(before._id, properties, session);
        return collections.update(before._id, { properties, listSettings }, session);
      });
      return toCollection(after!);
    },

    async setListSettings(id: string, listSettings: ListSettings): Promise<Collection> {
      const before = await find(id);
      requireMultiton(before);
      const problems = listSettingsProblems(listSettings, before.properties);
      if (problems.length > 0) {
        throw CollectionError("list_settings_invalid", {
          issues: problems.map((problem) => ({ path: problem.field, code: problem.reason })),
        });
      }
      const after = await transaction((session) =>
        collections.update(before._id, { listSettings }, session),
      );
      return toCollection(after!);
    },

    /**
     * A multiton only without subpages; a singleton with its page, whose images are released and
     * kept for 7 days.
     */
    async delete(id: string): Promise<CollectionDocument> {
      const document = await find(id);
      await transaction(async (session) => {
        if (
          document.type === "multiton" &&
          (await pages.countSubpages(document._id, session)) > 0
        ) {
          throw CollectionError("collection_not_empty");
        }
        await removeCollectionContent(dependencies, document._id, session);
        await uploads.dropRef(collectionRef(document._id), { session });
        await slugHistory.removeFor(document._id, session);
        await collections.delete(document._id, session);
      });
      return document;
    },

    async removePreviousSlug(id: string, entryId: string): Promise<Collection> {
      const document = await find(id);
      const removed = ObjectId.isValid(entryId)
        ? await slugHistory.remove(new ObjectId(entryId), document._id)
        : null;
      if (!removed) throw CollectionError("previous_slug_not_found");
      return toCollection(document);
    },
  };
}

/** The one page of a singleton, titled like the collection. */
function singletonPage(collection: CollectionDocument, now: Date): PageDocument {
  const meta = {
    title: { ...collection.label },
    seoTitle: EMPTY,
    seoDescription: EMPTY,
    ogImage: null,
  };
  return {
    _id: new ObjectId(),
    collectionId: collection._id,
    kind: "singleton",
    draft: { meta, blocks: [], properties: {} },
    published: null,
    firstPublishedAt: null,
    revision: 0,
    order: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export type CollectionsService = ReturnType<typeof createCollectionsService>;
