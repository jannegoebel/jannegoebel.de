import type { QuizQuestion } from "@jg/content";

/** A question whose texts say nothing: real ones never go into the repository. */
export const question = (number: number, changes: Partial<QuizQuestion> = {}): QuizQuestion => ({
  kind: "normal",
  correct: "b",
  question: { de: `Frage ${number}`, en: `Question ${number}` },
  answers: ["A", "B", "C", "D"].map((letter) => ({
    de: `Antwort ${letter}`,
    en: `Answer ${letter}`,
  })),
  ...changes,
});
