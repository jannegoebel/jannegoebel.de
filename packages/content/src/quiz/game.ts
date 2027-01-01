import { QUIZ_LEVELS, QUIZ_SAFETY_LEVELS, type QuizJoker } from "./constants.ts";
import { askJoker, NO_HINTS, type QuizHints } from "./jokers.ts";
import type { Random } from "./random.ts";
import type { QuizRound, RoundQuestion } from "./round.ts";

/** What stays the same while a question is played. */
type Playing = {
  round: QuizRound;
  /** Of the current question, from 1 to `QUIZ_LEVELS`. */
  level: number;
  /** Jokers used in this round. */
  used: QuizJoker[];
  /** What jokers said about this question; gone with the next one. */
  hints: QuizHints;
};

/**
 * Where a game stands; there is nothing else.
 *
 * - `question`: choosing, asking jokers, quitting
 * - `locked`: the answer is final, the suspense lasts
 * - `revealed`: right or wrong shows, "next" leads on
 * - `over`: `level` is the one reached, 0 at least
 */
export type QuizGame =
  | { stage: "intro"; round: QuizRound }
  | ({ stage: "question"; chosen: number | null } & Playing)
  | ({ stage: "locked"; chosen: number } & Playing)
  | ({ stage: "revealed"; chosen: number; right: boolean } & Playing)
  | { stage: "over"; result: "won" | "quit" | "lost"; level: number; round: QuizRound };

export type QuizAction =
  | { type: "start" }
  | { type: "choose"; answer: number }
  | { type: "joker"; joker: QuizJoker; random: Random }
  | { type: "lock" }
  | { type: "reveal" }
  | { type: "next" }
  | { type: "quit" }
  /** Another round, straight to its first question. */
  | { type: "restart"; round: QuizRound };

export function newGame(round: QuizRound): QuizGame {
  return { stage: "intro", round };
}

/** The question that is played or was just revealed. */
export function currentQuestion(game: Playing): RoundQuestion {
  return game.round[game.level - 1]!;
}

/** The level kept after a wrong answer, once `passed` levels are done: 0, 5 or 10. */
export function safetyLevel(passed: number): number {
  return Math.max(0, ...QUIZ_SAFETY_LEVELS.filter((level) => level <= passed));
}

/**
 * The game after `action`, for `useReducer`. An action that does not fit the stage changes
 * nothing and returns the same game: a second click or a late timer must not break a round.
 */
export function playQuiz(game: QuizGame, action: QuizAction): QuizGame {
  switch (game.stage) {
    case "intro":
      return action.type === "start" ? ask(game.round, 1, []) : game;
    case "question":
      return playQuestion(game, action);
    case "locked": {
      if (action.type !== "reveal") return game;
      const { right } = currentQuestion(game).answers[game.chosen]!;
      return { ...game, stage: "revealed", right };
    }
    case "revealed": {
      if (action.type !== "next") return game;
      const { round, level, used } = game;
      if (!game.right) {
        return { stage: "over", result: "lost", level: safetyLevel(level - 1), round };
      }
      if (level === QUIZ_LEVELS) return { stage: "over", result: "won", level, round };
      return ask(round, level + 1, used);
    }
    case "over":
      return action.type === "restart" ? ask(action.round, 1, []) : game;
  }
}

function playQuestion(
  game: Extract<QuizGame, { stage: "question" }>,
  action: QuizAction,
): QuizGame {
  const { chosen, hints, used } = game;
  switch (action.type) {
    case "choose": {
      const exists = action.answer in currentQuestion(game).answers;
      return exists && !hints.struck.includes(action.answer)
        ? { ...game, chosen: action.answer }
        : game;
    }
    case "joker": {
      if (used.includes(action.joker)) return game;
      const next = askJoker(action.joker, currentQuestion(game), hints, action.random);
      return {
        ...game,
        used: [...used, action.joker],
        hints: next,
        // 50:50 may take away the answer that was chosen.
        chosen: chosen !== null && next.struck.includes(chosen) ? null : chosen,
      };
    }
    case "lock":
      return chosen === null ? game : { ...game, stage: "locked", chosen };
    case "quit":
      return { stage: "over", result: "quit", level: game.level - 1, round: game.round };
    default:
      return game;
  }
}

function ask(round: QuizRound, level: number, used: QuizJoker[]): QuizGame {
  return { stage: "question", round, level, used, hints: NO_HINTS, chosen: null };
}
