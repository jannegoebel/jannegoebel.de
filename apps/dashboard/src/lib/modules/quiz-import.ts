import type { Language } from "@jg/content/plain";
import { QUIZ_ANSWER_LETTERS, type QuizAnswerLetter } from "@jg/content/quiz";
import type { QuizImportFieldsInput, QuizImportPreview } from "../api/internal/types.gen.ts";

export type ImportMode = QuizImportFieldsInput["mode"];
export type ImportRow = QuizImportPreview["rows"][number];
type Problem = ImportRow["problems"][number];

/** What an import does with a row: `replace` takes over what only exists already. */
export function rowState(
  { problems, duplicate }: Pick<ImportRow, "problems" | "duplicate">,
  mode: ImportMode,
): "valid" | "duplicate" | "invalid" {
  if (problems.length > 0) return "invalid";
  if (duplicate === "file" || (duplicate === "existing" && mode === "add")) return "duplicate";
  return "valid";
}

/** Why a row is not taken over, in terms the table has words for. */
export type RowReason =
  | { code: "kind_missing" | "kind_unknown" }
  | { code: "correct_missing" | "correct_unknown" | "correct_mismatch" }
  /** The question, and with it perhaps every answer, lacks a language. */
  | { code: "version_missing"; language: Language }
  | { code: "question_long"; language: Language }
  | { code: "answer_missing" | "answer_long"; letter: QuizAnswerLetter; language: Language }
  | { code: "extra_cells" };

export function rowReasons(problems: Problem[]): RowReason[] {
  const lacks = (column: string) =>
    problems.some((each) => each.column === column && each.reason === "required");
  /** A whole version that is missing is one reason, not five. */
  const lacksVersion = (language: Language) =>
    [`question_${language}`, ...QUIZ_ANSWER_LETTERS.map((letter) => `${letter}_${language}`)].every(
      lacks,
    );
  return problems.flatMap(({ column, reason }): RowReason[] => {
    if (column === null) return [{ code: "extra_cells" }];
    if (column === "kind") {
      return [{ code: reason === "required" ? "kind_missing" : "kind_unknown" }];
    }
    if (column === "correct") {
      if (reason === "required") return [{ code: "correct_missing" }];
      return [{ code: reason === "mismatch" ? "correct_mismatch" : "correct_unknown" }];
    }
    const [field, language] = column.split("_") as ["question" | QuizAnswerLetter, Language];
    const missing = reason === "required";
    if (field === "question") {
      return [{ code: missing ? "version_missing" : "question_long", language }];
    }
    if (missing && lacksVersion(language)) return [];
    return [{ code: missing ? "answer_missing" : "answer_long", letter: field, language }];
  });
}

/** Megabytes to one digit, rounded up: a file a little too large never reads as large enough. */
export const megabytes = (bytes: number): number => Math.ceil(bytes / 100_000) / 10;
