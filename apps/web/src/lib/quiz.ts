/** The quiz without React: a round in one language, the times of the show, what is announced. */
import type { Language } from "@jg/content";
import {
  currentQuestion,
  drawRound,
  QUIZ_ANSWER_LETTERS,
  QUIZ_LEVELS,
  type QuizGame,
  type QuizJoker,
  type QuizRound,
  type Random,
} from "@jg/content/quiz";
import type { PublicQuizQuestions } from "./api/public/types.gen.ts";

/** How long a stage lasts by itself, in milliseconds. */
export const QUIZ_TIMES = {
  /** The logo in full, where no pointer can uncover it. */
  logo: 1500,
  /** The level before its question. */
  level: 2500,
  suspense: 2500,
  /** With `prefers-reduced-motion`. */
  calmSuspense: 500,
} as const;

/** The first level whose right answer lets sparks fall. */
const SPARKS_FROM = 10;

/** Draws a round from the questions of the API, or null if there are too few. */
export function roundIn(
  language: Language,
  questions: PublicQuizQuestions["questions"],
  random: Random,
  avoid: readonly string[] = [],
): QuizRound | null {
  const sources = questions.map(({ id, correct, question, answers }) => ({
    id,
    correct,
    question: question[language],
    answers: answers.map((answer) => answer[language]),
  }));
  return drawRound(sources, random, avoid);
}

/** Where "Nochmal" gets its round: without the questions of the last one, if there are others. */
export function roundUrl(language: Language, last: QuizRound): string {
  return `/quiz/round?${new URLSearchParams({ lang: language, avoid: last.map(({ id }) => id).join(",") })}`;
}

/** A to D for an answer's index, as it is shown. */
export const letterOf = (answer: number): string => QUIZ_ANSWER_LETTERS[answer]!.toUpperCase();

/** The answer a key chooses: `A` to `D` or `1` to `4`; null for any other. */
export function answerOfKey(key: string): number | null {
  const letter = QUIZ_ANSWER_LETTERS.findIndex((each) => each === key.toLowerCase());
  if (letter >= 0) return letter;
  const number = ["1", "2", "3", "4"].indexOf(key);
  return number >= 0 ? number : null;
}

/** How dense the sparks fall, 0 to 1: from level 10 on more with every level, as in v2. */
export function sparksOf(game: QuizGame): number {
  const passed =
    game.stage === "over" ? game.level : game.stage === "revealed" && game.right ? game.level : 0;
  if (passed < SPARKS_FROM) return 0;
  return 0.2 + 0.8 * ((passed - SPARKS_FROM) / (QUIZ_LEVELS - SPARKS_FROM));
}

type Names = Record<QuizJoker | "right" | "wrong", string>;

/**
 * What a screen reader hears when a joker was asked, in the words the page already has: its name
 * and the letters it points to. 50:50 names the answers that are left.
 */
export function jokerNews(game: QuizGame, joker: QuizJoker, names: Names): string {
  if (game.stage !== "question") return "";
  const { struck, audience, phone, expert } = game.hints;
  const open = currentQuestion(game)
    .answers.map((_, index) => index)
    .filter((index) => !struck.includes(index));
  const results: Record<QuizJoker, string> = {
    fifty: open.map(letterOf).join(", "),
    audience: open.map((index) => `${letterOf(index)} ${audience?.[index] ?? 0} %`).join(", "),
    phone: phone === null ? "" : letterOf(phone),
    expert: expert === null ? "" : letterOf(expert),
  };
  return `${names[joker]}: ${results[joker]}`;
}

/** The same for the reveal: right, or wrong with the answer that was right. */
export function revealNews(game: QuizGame, names: Names): string {
  if (game.stage !== "revealed") return "";
  if (game.right) return names.right;
  const { answers } = currentQuestion(game);
  const right = answers.findIndex((answer) => answer.right);
  return `${names.wrong}. ${names.right}: ${letterOf(right)}, ${answers[right]!.text}`;
}
