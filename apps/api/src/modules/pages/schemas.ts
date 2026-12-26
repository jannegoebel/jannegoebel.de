import { type Block, BlocksSchema } from "@jg/blocks/schema";
import {
  LANGUAGES,
  type SingletonMeta,
  SingletonMetaSchema,
  type SubpageMeta,
  SubpageMetaSchema,
} from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";

/** What a page holds, in its draft and its published state alike. */
export type PageContent = {
  meta: SingletonMeta | SubpageMeta;
  blocks: Block[];
  /** Values of the collection's properties, by property id; only on subpages. */
  properties: Record<string, unknown>;
};

export type PageKind = "singleton" | "subpage";

/** A page of a collection: the draft that is edited, and what the website shows. */
export type PageDocument = {
  _id: ObjectId;
  collectionId: ObjectId;
  kind: PageKind;
  draft: PageContent;
  published: (PageContent & { at: Date }) | null;
  /** The day without `publishedAt` stands for. */
  firstPublishedAt: Date | null;
  /** Grows with every change, so two tabs cannot overwrite or publish each other unseen. */
  revision: number;
  /** The place in a multiton sorted by hand. */
  order: number;
  createdAt: Date;
  updatedAt: Date;
};

/** A snapshot made by publishing; the newest 20 per page are kept. */
export type VersionDocument = {
  _id: ObjectId;
  pageId: ObjectId;
  number: number;
  content: PageContent;
  at: Date;
};

/** A block layout a new subpage of a multiton can start with; afterwards they are apart. */
export type TemplateDocument = {
  _id: ObjectId;
  collectionId: ObjectId;
  name: string;
  blocks: Block[];
  createdAt: Date;
  updatedAt: Date;
};

export const MAX_VERSIONS = 20;

/** The references of a page's uploads, as `uploads.sync` takes them. */
export const pageRefs = (id: ObjectId) => ({
  draft: `page:${id.toHexString()}:draft`,
  published: `page:${id.toHexString()}:published`,
});
export const versionRef = (id: ObjectId) => `page-version:${id.toHexString()}`;
export const templateRef = (id: ObjectId) => `template:${id.toHexString()}`;

// ----- API shapes -----

const LanguageSchema = z.enum(LANGUAGES);

/** The meta of either kind; the service checks it against the page's own. */
const PageMetaSchema = z.union([SubpageMetaSchema, SingletonMetaSchema]).meta({ id: "PageMeta" });

export const PageContentSchema = z
  .object({
    meta: PageMetaSchema,
    blocks: BlocksSchema,
    properties: z.record(z.string(), z.unknown()),
  })
  .meta({ id: "PageContent" });

const PublishedContentSchema = PageContentSchema.extend({ at: z.iso.datetime() }).meta({
  id: "PublishedContent",
});

export const PAGE_STATES = ["draft", "published", "changed"] as const;
export type PageState = (typeof PAGE_STATES)[number];

const MissingFieldSchema = z
  .object({
    path: z.string().meta({ description: "E.g. `blocks.3.alt`" }),
    language: LanguageSchema.nullable(),
    reason: z.enum(["translation", "required", "image_alt"]),
  })
  .meta({ id: "MissingField", description: "What keeps the draft from being published" });

const PreviousSlugSchema = z
  .object({
    id: z.string(),
    language: LanguageSchema,
    slug: z.string(),
    createdAt: z.iso.datetime(),
  })
  .meta({ id: "PagePreviousSlug" });

export const PageSchema = z
  .object({
    id: z.string(),
    collectionId: z.string(),
    kind: z.enum(["singleton", "subpage"]),
    state: z.enum(PAGE_STATES).meta({
      description: "draft: never published; changed: the draft differs from what is published",
    }),
    revision: z.int().meta({
      description:
        "Send it with the next draft, and to publish, discard or restore; grows with every change",
    }),
    draft: PageContentSchema,
    published: PublishedContentSchema.nullable(),
    firstPublishedAt: z.iso.datetime().nullable(),
    missing: z.array(MissingFieldSchema),
    previousSlugs: z.array(PreviousSlugSchema),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "Page" });
export type Page = z.infer<typeof PageSchema>;

export const PageSummarySchema = z
  .object({
    id: z.string(),
    title: z.object({ de: z.string(), en: z.string() }),
    slug: z.object({ de: z.string(), en: z.string() }),
    state: z.enum(PAGE_STATES),
    properties: z.record(z.string(), z.unknown()).meta({ description: "The draft's values" }),
    publishedAt: z.iso.date().nullable().meta({ description: "The day the website shows" }),
    order: z.int(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "PageSummary" });
export type PageSummary = z.infer<typeof PageSummarySchema>;

export const DraftInputSchema = z
  .strictObject({
    revision: z.int().min(0),
    content: PageContentSchema,
  })
  .meta({ id: "PageDraft" });
export type DraftInput = z.infer<typeof DraftInputSchema>;

/** What publishes or replaces the draft says which one it means. */
export const DraftRevisionSchema = z
  .strictObject({
    revision: z.int().min(0).meta({ description: "Of the draft as it was last seen" }),
  })
  .meta({ id: "PageDraftRevision" });

export const NewSubpageSchema = z
  .strictObject({
    title: z.object({
      de: z.string().trim().min(1).max(120),
      en: z.string().trim().min(1).max(120),
    }),
    template: z.string().optional().meta({ description: "A template of the collection" }),
  })
  .meta({ id: "NewSubpage" });
export type NewSubpage = z.infer<typeof NewSubpageSchema>;

export const PageOrderSchema = z
  .strictObject({ pages: z.array(z.string()).meta({ description: "Every subpage, in order" }) })
  .meta({ id: "PageOrder" });

const PublishedVersionSchema = z.object({
  id: z.string(),
  number: z.int(),
  at: z.iso.datetime(),
  title: z.object({ de: z.string(), en: z.string() }),
});

export const VERSION_CHANGES = ["title", "blocks", "properties", "settings"] as const;
export type VersionChange = (typeof VERSION_CHANGES)[number];

export const VersionSummarySchema = PublishedVersionSchema.extend({
  blocks: z.int().meta({ description: "How many blocks it has; those in columns do not count" }),
  changes: z.array(z.enum(VERSION_CHANGES)).nullable().meta({
    description:
      "What differs from the version before; `settings` is the rest of the meta. Null for the oldest one kept",
  }),
}).meta({ id: "VersionSummary" });

export const VersionSchema = PublishedVersionSchema.extend({ content: PageContentSchema }).meta({
  id: "Version",
});

export const TemplateSchema = z
  .object({
    id: z.string(),
    collectionId: z.string(),
    name: z.string(),
    blocks: BlocksSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "Template" });
export type Template = z.infer<typeof TemplateSchema>;

export const TemplateInputSchema = z
  .strictObject({ name: z.string().trim().min(1).max(60), blocks: BlocksSchema })
  .meta({ id: "TemplateFields" });
export type TemplateInput = z.infer<typeof TemplateInputSchema>;

export const IdParamsSchema = z.object({ id: z.string() });
export const VersionParamsSchema = z.object({ id: z.string(), versionId: z.string() });
export const PreviousSlugParamsSchema = z.object({ id: z.string(), entryId: z.string() });
