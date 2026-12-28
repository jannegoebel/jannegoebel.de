/**
 * Values of the quiz without zod, for the dashboard's form, the import and the game: they come
 * through `@jg/content/quiz`.
 */

/** `normal` has exactly one right answer; in an `obligatory` question all four are right. */
export const QUIZ_KINDS = ["normal", "obligatory"] as const;
export type QuizKind = (typeof QUIZ_KINDS)[number];

export const QUIZ_ANSWER_LETTERS = ["a", "b", "c", "d"] as const;
export type QuizAnswerLetter = (typeof QUIZ_ANSWER_LETTERS)[number];

/** Which answer is right, as the file for import and export writes it. */
export const QUIZ_CORRECT = [...QUIZ_ANSWER_LETTERS, "all"] as const;
export type QuizCorrect = (typeof QUIZ_CORRECT)[number];

/**
 * Characters of a text, questions of a file and of the whole quiz, and bytes of a file: enough for
 * an export of that many questions in German and English, however long, so an import reads it.
 */
export const QUIZ_LIMITS = {
  question: 300,
  answer: 150,
  questions: 2000,
  fileBytes: 8_000_000,
} as const;

/** Questions of a round, and so its levels. With fewer there is no game. */
export const QUIZ_LEVELS = 15;

/** Whoever passed one of these levels keeps it after a wrong answer. */
export const QUIZ_SAFETY_LEVELS = [5, 10] as const;

export const QUIZ_JOKERS = ["fifty", "audience", "phone", "expert"] as const;
export type QuizJoker = (typeof QUIZ_JOKERS)[number];

/** How often a joker points to a right answer. */
export const QUIZ_JOKER_CHANCES = { audience: 0.75, phone: 0.6, expert: 0.8 } as const;

/** How sure the person on the phone is, in percent. Says nothing about being right. */
export const QUIZ_PHONE_CONFIDENCE = { min: 50, max: 95 } as const;

/** Percent of the audience for the answer in front, by how many answers are left. */
export const QUIZ_AUDIENCE_LEAD = {
  four: { min: 40, max: 70 },
  two: { min: 55, max: 85 },
} as const;
