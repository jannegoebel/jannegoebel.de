import { HttpUrlSchema, type Localized, UploadIdSchema } from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import { ImageSchema, PublicImageSchema } from "../../schemas/image.ts";

/** Education and profession share the upper timeline of the website, hobbies have the lower. */
export const RESUME_ENTRY_KINDS = ["education", "profession", "hobby"] as const;
const KindSchema = z.enum(RESUME_ENTRY_KINDS);

/** `2026-12`: compares as text. */
const MonthSchema = z.string().regex(/^(?:19|20)\d{2}-(?:0[1-9]|1[0-2])$/, "month_invalid");

const TitleTextSchema = z.string().trim().min(1, "required").max(120);

/** Entries have no draft: whatever is saved shows at once, so nothing may be half filled. */
export const ResumeEntryInputSchema = z
  .strictObject({
    kind: KindSchema,
    organization: z.strictObject({
      name: z.string().trim().min(1, "required").max(120),
      url: HttpUrlSchema.max(2000).nullable(),
    }),
    logo: UploadIdSchema.nullable().meta({ description: "An upload with the purpose `logo`" }),
    title: z
      .strictObject({ de: TitleTextSchema, en: TitleTextSchema })
      .nullable()
      .meta({ description: "In both languages or null: then the organization stands alone" }),
    tags: z
      .array(z.string().trim().min(1, "required").max(40))
      .max(20)
      .refine((tags) => new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length, {
        error: "tag_duplicate",
      })
      .meta({ description: "The same in both languages, without `#`" }),
    start: MonthSchema.meta({ example: "2023-01" }),
    end: MonthSchema.nullable().meta({ description: "Null while it goes on" }),
  })
  // The same month is fine: an entry of a few weeks.
  .refine(({ start, end }) => end === null || end >= start, {
    path: ["end"],
    error: "end_before_start",
  })
  .meta({ id: "ResumeEntryFields" });
export type ResumeEntryInput = z.infer<typeof ResumeEntryInputSchema>;

export const ResumeEntryParamsSchema = z.object({ id: z.string() });

const shared = {
  id: z.string(),
  kind: KindSchema,
  organization: z.object({ name: z.string(), url: z.string().nullable() }),
  title: z.object({ de: z.string(), en: z.string() }).nullable(),
  tags: z.array(z.string()),
  start: z.string().meta({ description: "The month it began, `2023-01`" }),
  end: z.string().nullable().meta({ description: "The month it ended; null while it goes on" }),
};

export const ResumeEntrySchema = z
  .object({
    ...shared,
    logo: ImageSchema.nullable(),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "ResumeEntry" });
export type ResumeEntry = z.infer<typeof ResumeEntrySchema>;

export const PublicResumeSchema = z
  .object({
    entries: z
      .array(z.object({ ...shared, logo: PublicImageSchema.nullable() }))
      .meta({ description: "Newest first; ongoing ones before others of the same start" }),
  })
  .meta({ id: "PublicResume" });
export type PublicResume = z.infer<typeof PublicResumeSchema>;

export type ResumeEntryDocument = {
  _id: ObjectId;
  kind: (typeof RESUME_ENTRY_KINDS)[number];
  organization: { name: string; url: string | null };
  logo: string | null;
  title: Localized<string> | null;
  tags: string[];
  start: string;
  end: string | null;
  createdAt: Date;
  updatedAt: Date;
};

/** The reference of an entry's logo, as `uploads.sync` takes it. */
export const resumeEntryRef = (id: ObjectId) => `resume-entry:${id.toHexString()}`;
