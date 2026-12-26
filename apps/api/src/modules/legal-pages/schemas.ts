import { DaySchema, LANGUAGES, LEGAL_PAGE_KEYS, type LegalPageKey, localized } from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";

/** Longer than a page's Markdown: a privacy policy is one text, not many blocks. */
export const LEGAL_TEXT_MAX_LENGTH = 50_000;

/** Markdown per language. A draft may hold anything; publishing needs both and no images. */
export const LegalContentSchema = localized(z.string().max(LEGAL_TEXT_MAX_LENGTH), {
  required: true,
});
export type LegalContent = z.infer<typeof LegalContentSchema>;

export const LegalPageKeySchema = z.enum(LEGAL_PAGE_KEYS);

const DateSchema = DaySchema.meta({
  description: "The day the text is as of, shown above it",
  example: "2026-12-20",
});

export const LEGAL_PAGE_STATES = ["draft", "published", "changed"] as const;
export type LegalPageState = (typeof LEGAL_PAGE_STATES)[number];
const StateSchema = z.enum(LEGAL_PAGE_STATES).meta({
  description: "draft: never published; changed: the draft differs from the last version",
});

export const LegalPageSummarySchema = z
  .object({
    key: LegalPageKeySchema,
    state: StateSchema,
    effectiveDate: DateSchema.nullable().meta({ description: "Of the last version" }),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "LegalPageSummary" });
export type LegalPageSummary = z.infer<typeof LegalPageSummarySchema>;

const MissingTextSchema = z
  .object({
    language: z.enum(LANGUAGES),
    reason: z.enum(["required", "translation", "image"]).meta({
      description:
        "translation: only the other language has text; image: the text has an image, which legal texts cannot show",
    }),
  })
  .meta({ id: "MissingLegalText", description: "What keeps the draft from being published" });
export type MissingText = z.infer<typeof MissingTextSchema>;

export const LegalVersionSummarySchema = z
  .object({
    id: z.string(),
    number: z.int(),
    effectiveDate: DateSchema,
    at: z.iso.datetime().meta({ description: "When it was published" }),
  })
  .meta({ id: "LegalVersionSummary" });
export type LegalVersionSummary = z.infer<typeof LegalVersionSummarySchema>;

export const LegalVersionSchema = LegalVersionSummarySchema.extend({
  content: LegalContentSchema,
}).meta({ id: "LegalVersion" });
export type LegalVersion = z.infer<typeof LegalVersionSchema>;

export const LegalPageSchema = z
  .object({
    key: LegalPageKeySchema,
    state: StateSchema,
    revision: z.int().meta({
      description:
        "Send it with the next draft, and to publish, discard or restore; grows with every change",
    }),
    draft: LegalContentSchema,
    published: LegalVersionSchema.nullable().meta({
      description: "The last version, which the website shows",
    }),
    missing: z.array(MissingTextSchema),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "LegalPage" });
export type LegalPage = z.infer<typeof LegalPageSchema>;

const RevisionSchema = z.int().min(0).meta({ description: "Of the draft as it was last seen" });

export const LegalDraftInputSchema = z
  .strictObject({ revision: RevisionSchema, content: LegalContentSchema })
  .meta({ id: "LegalPageDraft" });
export type LegalDraftInput = z.infer<typeof LegalDraftInputSchema>;

export const LegalRevisionSchema = z
  .strictObject({ revision: RevisionSchema })
  .meta({ id: "LegalPageDraftRevision" });

export const LegalPublicationSchema = z
  .strictObject({
    revision: RevisionSchema,
    effectiveDate: DaySchema.meta({
      description: "From the last version's date to today (Berlin time)",
      example: "2026-12-20",
    }),
  })
  .meta({ id: "LegalPagePublication" });
export type LegalPublication = z.infer<typeof LegalPublicationSchema>;

export const LegalPageParamsSchema = z.object({ key: LegalPageKeySchema });
export const LegalVersionParamsSchema = z.object({
  key: LegalPageKeySchema,
  versionId: z.string(),
});

export const PublicLegalPageSchema = z
  .object({
    effectiveDate: DateSchema,
    html: z.object({ de: z.string(), en: z.string() }).meta({
      description: "Safe HTML; headings start at `<h2>`, the title is the module's label",
    }),
  })
  .meta({ id: "PublicLegalPage" });
export type PublicLegalPage = z.infer<typeof PublicLegalPageSchema>;

/** One of the two texts: its draft. What the website shows is the last version. */
export type LegalPageDocument = {
  _id: LegalPageKey;
  draft: LegalContent;
  /** Grows with every change, so two tabs cannot overwrite or publish each other unseen. */
  revision: number;
  updatedAt: Date;
};

/** A published text. All are kept and never change: they prove what applied when. */
export type LegalVersionDocument = {
  _id: ObjectId;
  page: LegalPageKey;
  number: number;
  content: LegalContent;
  /** `2026-12-20`: compares as text. */
  effectiveDate: string;
  at: Date;
};
