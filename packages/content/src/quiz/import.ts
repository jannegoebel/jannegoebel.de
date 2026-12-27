import type { z } from "zod";
import type { Localized } from "../languages.ts";
import { QUIZ_ANSWER_LETTERS, QUIZ_LIMITS } from "./constants.ts";
import { parseCsv } from "./csv.ts";
import { QUIZ_COLUMNS, type QuizCells, type QuizColumn } from "./file.ts";
import { type QuizQuestion, QuizQuestionSchema, quizQuestionKeys } from "./question.ts";

/**
 * Why a row cannot be imported.
 *
 * - `required`: the cell is empty
 * - `too_long`: more characters than `QUIZ_LIMITS`
 * - `invalid`: a kind or an answer that does not exist
 * - `mismatch`: `all` for a `normal` question, or one letter for an `obligatory` one
 * - `extra_cells`: more cells than columns, mostly a text with the delimiter but without quotes;
 *   `column` is null
 */
export type QuizRowProblem = {
  column: QuizColumn | null;
  reason: "required" | "too_long" | "invalid" | "mismatch" | "extra_cells";
};

export type QuizRow = {
  /** The row as a spreadsheet counts it, with the head as 1; in JSON the place in the list. */
  line: number;
  /** As in the file, for the preview. */
  cells: QuizCells;
  /** Null if the row has problems. */
  question: QuizQuestion | null;
  problems: QuizRowProblem[];
  /** The same question stands further up in the file, or exists already. */
  duplicate: "file" | "existing" | null;
};

export type QuizFile =
  | { ok: true; rows: QuizRow[] }
  | {
      ok: false;
      /** `empty`: readable, but without a single question; `too_many`: see `QUIZ_LIMITS`. */
      reason: "unreadable" | "empty" | "too_many";
    };

/** `add` keeps the existing questions, `replace` deletes them first. */
export type QuizImportMode = "add" | "replace";

type RawRow = { line: number; cells: QuizCells; extra: boolean };

/**
 * Reads a CSV or JSON file and checks every row. `existing` are the questions that are saved
 * already. Nothing is imported here: see `questionsToImport`.
 */
export function readQuizFile(
  bytes: Uint8Array,
  existing: Iterable<Localized<string>> = [],
): QuizFile {
  const text = decode(bytes).trim();
  const raw = /^[[{]/.test(text) ? readJson(text) : readCsv(text);
  if (raw === null) return { ok: false, reason: "unreadable" };
  if (raw.length === 0) return { ok: false, reason: "empty" };
  if (raw.length > QUIZ_LIMITS.fileQuestions) return { ok: false, reason: "too_many" };
  return { ok: true, rows: markDuplicates(raw.map(checkRow), existing) };
}

/** The questions an import in `mode` takes over, in the order of the file. */
export function questionsToImport(rows: readonly QuizRow[], mode: QuizImportMode): QuizQuestion[] {
  return rows.flatMap(({ question, duplicate }) =>
    question && (duplicate === null || (duplicate === "existing" && mode === "replace"))
      ? [question]
      : [],
  );
}

/** UTF-8 with or without BOM; else the code page in which a German Excel saves a plain CSV. */
function decode(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function readCsv(text: string): RawRow[] | null {
  const headLine = text.split(/[\r\n]/, 1)[0]!;
  // The one delimiter that yields every column. Columns may stand in any order.
  const delimiter = [";", ",", "\t"].find((each) => {
    const head = headOf(parseCsv(headLine, each));
    return QUIZ_COLUMNS.every((column) => head.includes(column));
  });
  if (delimiter === undefined) return null;
  const rows = parseCsv(text, delimiter);
  if (rows === null) return null;
  const head = headOf(rows);
  return rows.flatMap((row, index) => {
    if (index === 0 || row.every(isBlank)) return [];
    const cells = toCells((column) => row[head.indexOf(column)]);
    // Spreadsheets like to add empty columns; one without a name but with text is a mistake.
    const extra = row.some((cell, at) => !head[at] && !isBlank(cell));
    return [{ line: index + 1, cells, extra }];
  });
}

const headOf = (rows: string[][] | null): string[] =>
  (rows?.[0] ?? []).map((name) => name.trim().toLowerCase());

const isBlank = (cell: string) => cell.trim() === "";

function readJson(text: string): RawRow[] | null {
  let list: unknown;
  try {
    list = JSON.parse(text);
  } catch {
    return null;
  }
  if (!Array.isArray(list)) return null;
  return list.map((item: unknown, index) => ({
    line: index + 1,
    cells: toCells((column) => (item as Record<string, unknown> | null)?.[column]),
    extra: false,
  }));
}

/** A number is a text here, e.g. a year as an answer; anything else counts as empty. */
function toCells(valueOf: (column: QuizColumn) => unknown): QuizCells {
  return Object.fromEntries(
    QUIZ_COLUMNS.map((column) => {
      const value = valueOf(column);
      const text = typeof value === "string" || typeof value === "number" ? String(value) : "";
      // Excel writes "All" where someone typed "all".
      const trimmed = text.trim();
      return [column, column === "kind" || column === "correct" ? trimmed.toLowerCase() : trimmed];
    }),
  ) as QuizCells;
}

function checkRow({ line, cells, extra }: RawRow): QuizRow {
  const parsed = QuizQuestionSchema.safeParse({
    kind: cells.kind,
    correct: cells.correct,
    question: { de: cells.question_de, en: cells.question_en },
    answers: QUIZ_ANSWER_LETTERS.map((letter) => ({
      de: cells[`${letter}_de`],
      en: cells[`${letter}_en`],
    })),
  });
  const problems: QuizRowProblem[] = [
    ...(extra ? [{ column: null, reason: "extra_cells" as const }] : []),
    ...(parsed.error?.issues ?? []).map((issue) => toProblem(issue, cells)),
  ];
  const question = problems.length === 0 ? parsed.data! : null;
  return { line, cells, question, problems, duplicate: null };
}

function toProblem(issue: z.core.$ZodIssue, cells: QuizCells): QuizRowProblem {
  const column = columnOf(issue.path);
  if (cells[column] === "") return { column, reason: "required" };
  if (issue.code === "too_big") return { column, reason: "too_long" };
  return { column, reason: issue.code === "custom" ? "mismatch" : "invalid" };
}

/** `answers.0.de` → `a_de`, `question.en` → `question_en`, `kind` → `kind`. */
function columnOf(path: PropertyKey[]): QuizColumn {
  const [field, ...rest] = path;
  const [index, language] = rest;
  const name =
    field === "answers"
      ? `${QUIZ_ANSWER_LETTERS[index as number]!}_${String(language)}`
      : [field, ...rest].join("_");
  return name as QuizColumn;
}

/** Of several equal rows the first one counts. One with problems does not count at all. */
function markDuplicates(rows: QuizRow[], existing: Iterable<Localized<string>>): QuizRow[] {
  const saved = createSeen();
  for (const question of existing) saved.add(question);
  const above = createSeen();
  return rows.map((row) => {
    if (row.question === null) return row;
    const { question } = row.question;
    if (above.has(question)) return { ...row, duplicate: "file" };
    above.add(question);
    return saved.has(question) ? { ...row, duplicate: "existing" } : row;
  });
}

function createSeen() {
  const seen = { de: new Set<string>(), en: new Set<string>() };
  return {
    add(question: Localized<string>) {
      const { de, en } = quizQuestionKeys(question);
      seen.de.add(de);
      seen.en.add(en);
    },
    has(question: Localized<string>) {
      const { de, en } = quizQuestionKeys(question);
      return seen.de.has(de) || seen.en.has(en);
    },
  };
}
