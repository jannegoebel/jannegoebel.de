import { z } from "zod";
import type { Localized } from "../languages.ts";
import { QUIZ_ANSWER_LETTERS, QUIZ_CORRECT, QUIZ_KINDS, QUIZ_LIMITS } from "./constants.ts";

const text = (max: number) => z.string().trim().min(1, "required").max(max);
const inBoth = (max: number) => z.strictObject({ de: text(max), en: text(max) });

/**
 * A question as it is saved. There is no draft, so nothing may be missing. `correct` names the
 * right answer, or `all` for an `obligatory` question.
 */
export const QuizQuestionSchema = z
  .strictObject({
    kind: z.enum(QUIZ_KINDS),
    correct: z.enum(QUIZ_CORRECT),
    question: inBoth(QUIZ_LIMITS.question),
    answers: z.array(inBoth(QUIZ_LIMITS.answer)).length(QUIZ_ANSWER_LETTERS.length),
  })
  .refine(({ kind, correct }) => (kind === "obligatory") === (correct === "all"), {
    path: ["correct"],
    error: "correct_mismatch",
  });
export type QuizQuestion = z.infer<typeof QuizQuestionSchema>;

/**
 * A question's text for finding duplicates, per language: without case, punctuation and
 * repeated spaces. Two questions are the same if either language is.
 */
export function quizQuestionKeys(question: Localized<string>): Localized<string> {
  return { de: questionKey(question.de), en: questionKey(question.en) };
}

function questionKey(text: string): string {
  const plain = text.normalize("NFC").toLowerCase();
  const collapse = (value: string) => value.replace(/\s+/g, " ").trim();
  // A question of nothing but punctuation is still one of its own.
  return collapse(plain.replace(/\p{P}+/gu, "")) || collapse(plain);
}
