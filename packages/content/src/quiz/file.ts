import type { QuizQuestion } from "./question.ts";

/** The columns of a CSV, and the keys of an object in a JSON file. */
export const QUIZ_COLUMNS = [
  "kind",
  "correct",
  "question_de",
  "question_en",
  "a_de",
  "a_en",
  "b_de",
  "b_en",
  "c_de",
  "c_en",
  "d_de",
  "d_en",
] as const;
export type QuizColumn = (typeof QUIZ_COLUMNS)[number];
export type QuizCells = Record<QuizColumn, string>;

function toCells({ kind, correct, question, answers }: QuizQuestion): QuizCells {
  const [a, b, c, d] = answers;
  return {
    kind,
    correct,
    question_de: question.de,
    question_en: question.en,
    a_de: a!.de,
    a_en: a!.en,
    b_de: b!.de,
    b_en: b!.en,
    c_de: c!.de,
    c_en: c!.en,
    d_de: d!.de,
    d_en: d!.en,
  };
}

/** A CSV that a German Excel opens in columns and with umlauts: semicolons and a BOM. */
export function writeQuizCsv(questions: readonly QuizQuestion[]): string {
  const quote = (cell: string) =>
    /["\r\n;,\t]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell;
  const lines = questions.map(toCells).map((cells) => QUIZ_COLUMNS.map((key) => cells[key]));
  return `\uFEFF${[QUIZ_COLUMNS, ...lines].map((line) => `${line.map(quote).join(";")}\r\n`).join("")}`;
}

export function writeQuizJson(questions: readonly QuizQuestion[]): string {
  return `${JSON.stringify(questions.map(toCells), null, 2)}\n`;
}

const example = (number: number, answer: Pick<QuizQuestion, "kind" | "correct">): QuizQuestion => ({
  ...answer,
  question: { de: `Frage ${number}`, en: `Question ${number}` },
  answers: ["A", "B", "C", "D"].map((letter) => ({
    de: `Antwort ${letter}`,
    en: `Answer ${letter}`,
  })),
});

/** What the template for an import holds: one question of each kind. */
export const QUIZ_EXAMPLE: readonly QuizQuestion[] = [
  example(1, { kind: "normal", correct: "a" }),
  example(2, { kind: "obligatory", correct: "all" }),
];
