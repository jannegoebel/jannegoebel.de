import {
  type Localized,
  QUIZ_COLUMNS,
  QUIZ_CORRECT,
  QUIZ_KINDS,
  QUIZ_LIMITS,
  type QuizQuestion as QuizQuestionFields,
  QuizQuestionSchema as QuizQuestionFieldsSchema,
} from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";

export const QuizQuestionInputSchema = QuizQuestionFieldsSchema.meta({ id: "QuizQuestionFields" });

export const QuizQuestionParamsSchema = z.object({ id: z.string() });

const KindSchema = z.enum(QUIZ_KINDS);
const CorrectSchema = z
  .enum(QUIZ_CORRECT)
  .meta({ description: "The right answer; `all` for an `obligatory` question" });
const LocalizedTextSchema = z.object({ de: z.string(), en: z.string() });
const AnswersSchema = z.array(LocalizedTextSchema).meta({ description: "Four, A to D" });

export const QuizQuestionSchema = z
  .object({
    id: z.string(),
    kind: KindSchema,
    correct: CorrectSchema,
    question: LocalizedTextSchema,
    answers: AnswersSchema,
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "QuizQuestion" });
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

export const QuizQuestionQuerySchema = z.object({
  search: z.string().trim().max(100).optional().meta({
    description: "Part of the question or an answer, in either language",
  }),
  kind: KindSchema.optional(),
  before: z
    .string()
    .regex(/^[0-9a-f]{24}$/)
    .optional()
    .meta({ description: "Only questions older than this one; `next` of the previous page" }),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export type QuizQuestionQuery = z.infer<typeof QuizQuestionQuerySchema>;

export const QuizQuestionPageSchema = z
  .object({
    questions: z.array(QuizQuestionSchema).meta({ description: "Newest first" }),
    next: z
      .string()
      .nullable()
      .meta({ description: "`before` for the next page; null at the end" }),
    found: z.int().meta({ description: "Questions that match, on all pages" }),
    total: z.int().meta({ description: "Questions there are, whatever was searched for" }),
  })
  .meta({ id: "QuizQuestionPage" });
export type QuizQuestionPage = z.infer<typeof QuizQuestionPageSchema>;

const FileSchema = z.base64().meta({
  description: `The bytes of a CSV or JSON file in Base64: at most ${QUIZ_LIMITS.fileBytes}, with up to ${QUIZ_LIMITS.fileQuestions} questions`,
});

/** Room for a file of the largest size in Base64, a third longer, and the JSON around it. */
export const QUIZ_IMPORT_BODY_LIMIT = Math.ceil(QUIZ_LIMITS.fileBytes / 3) * 4 + 1024;

export const QuizImportPreviewInputSchema = z
  .strictObject({ file: FileSchema })
  .meta({ id: "QuizImportPreviewFields" });

export const QuizImportInputSchema = z
  .strictObject({
    file: FileSchema,
    mode: z.enum(["add", "replace"]).meta({
      description: "`add` skips duplicates; `replace` deletes every existing question first",
    }),
  })
  .meta({ id: "QuizImportFields" });
export type QuizImportInput = z.infer<typeof QuizImportInputSchema>;

export const QuizImportPreviewSchema = z
  .object({
    rows: z.array(
      z.object({
        line: z.int().meta({
          description: "As a spreadsheet counts, the head is 1; in JSON the place in the list",
        }),
        kind: z.string().meta({ description: "As in the file, like the other texts" }),
        correct: z.string(),
        question: LocalizedTextSchema,
        problems: z
          .array(
            z.object({
              column: z.enum(QUIZ_COLUMNS).nullable(),
              reason: z.enum(["required", "too_long", "invalid", "mismatch", "extra_cells"]),
            }),
          )
          .meta({ description: "Why the row cannot be taken over; empty if it can" }),
        duplicate: z.enum(["file", "existing"]).nullable().meta({
          description: "The question stands further up in the file, or exists already",
        }),
      }),
    ),
    importable: z
      .object({ add: z.int(), replace: z.int() })
      .meta({ description: "How many questions an import takes over, per mode" }),
    existing: z.int().meta({ description: "How many questions `replace` deletes" }),
  })
  .meta({ id: "QuizImportPreview" });
export type QuizImportPreview = z.infer<typeof QuizImportPreviewSchema>;

export const QuizImportSchema = z
  .object({ imported: z.int(), deleted: z.int() })
  .meta({ id: "QuizImport" });
export type QuizImport = z.infer<typeof QuizImportSchema>;

export const QuizExportQuerySchema = z.object({ format: z.enum(["csv", "json"]) });
export type QuizExportFormat = z.infer<typeof QuizExportQuerySchema>["format"];

export const QuizExportSchema = z
  .object({ content: z.string().meta({ description: "The file's text; a CSV begins with a BOM" }) })
  .meta({ id: "QuizExport" });

export const PublicQuizQuestionsSchema = z
  .object({
    questions: z.array(
      z.object({
        id: z.string(),
        correct: CorrectSchema,
        question: LocalizedTextSchema,
        answers: AnswersSchema,
      }),
    ),
  })
  .meta({ id: "PublicQuizQuestions" });
export type PublicQuizQuestions = z.infer<typeof PublicQuizQuestionsSchema>;

export type QuizQuestionDocument = QuizQuestionFields & {
  /** Begins with the time, so it also puts the questions in order. */
  _id: ObjectId;
  /** The question's text as duplicates are found by it, unique in each language. */
  keys: Localized<string>;
  createdAt: Date;
  updatedAt: Date;
};
