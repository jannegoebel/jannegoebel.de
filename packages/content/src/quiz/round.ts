import { QUIZ_ANSWER_LETTERS, QUIZ_LEVELS, type QuizCorrect } from "./constants.ts";
import { type Random, shuffle } from "./random.ts";

/** A question in one language, as the public API hands it out. */
export type QuizSourceQuestion = {
  id: string;
  question: string;
  /** Four, A to D. */
  answers: readonly string[];
  correct: QuizCorrect;
};

/**
 * A question as it is played: its answers in random order. It does not name its kind, because no
 * joker may give away that every answer is right.
 */
export type RoundQuestion = {
  id: string;
  question: string;
  answers: { text: string; right: boolean }[];
};

/** `QUIZ_LEVELS` questions, one per level. */
export type QuizRound = RoundQuestion[];

/**
 * Draws a round, or null if there are too few questions. Questions of the last round (`avoid`)
 * only fill up what the others leave open.
 */
export function drawRound(
  questions: readonly QuizSourceQuestion[],
  random: Random,
  avoid: readonly string[] = [],
): QuizRound | null {
  if (questions.length < QUIZ_LEVELS) return null;
  const recent = new Set(avoid);
  const shuffled = shuffle(random, questions);
  const drawn = [
    ...shuffled.filter(({ id }) => !recent.has(id)),
    ...shuffled.filter(({ id }) => recent.has(id)),
  ].slice(0, QUIZ_LEVELS);
  // Once more, so that repeated questions do not all wait at the end.
  return shuffle(random, drawn).map((question) => ({
    id: question.id,
    question: question.question,
    answers: shuffle(
      random,
      question.answers.map((text, index) => ({
        text,
        right: question.correct === "all" || question.correct === QUIZ_ANSWER_LETTERS[index],
      })),
    ),
  }));
}
