import {
  QUIZ_AUDIENCE_LEAD,
  QUIZ_JOKER_CHANCES,
  QUIZ_PHONE_CONFIDENCE,
  type QuizJoker,
} from "./constants.ts";
import { pick, type Random, randomInt, shuffle } from "./random.ts";
import type { RoundQuestion } from "./round.ts";

/** What the jokers said about the current question. Answers are given by their index. */
export type QuizHints = {
  /** Answers that 50:50 took away: they can no longer be chosen. */
  struck: number[];
  /** Percent per answer, 100 in total; null for one that was already struck. */
  audience: (number | null)[] | null;
  phone: { answer: number; confidence: number } | null;
  expert: number | null;
};

export const NO_HINTS: QuizHints = { struck: [], audience: null, phone: null, expert: null };

/** The hints with what `joker` adds. It only considers answers that can still be chosen. */
export function askJoker(
  joker: QuizJoker,
  question: RoundQuestion,
  hints: QuizHints,
  random: Random,
): QuizHints {
  const open = question.answers.map((_, index) => index).filter((i) => !hints.struck.includes(i));
  const right = open.filter((index) => question.answers[index]!.right);
  const wrong = open.filter((index) => !question.answers[index]!.right);
  /** A right answer in `chance` of all cases, else a wrong one; any if all are right. */
  const guess = (chance: number) =>
    pick(random, random() < chance || wrong.length === 0 ? right : wrong);

  switch (joker) {
    case "fifty": {
      const struck = shuffle(random, wrong.length === 0 ? right : wrong).slice(0, 2);
      return { ...hints, struck: struck.sort((a, b) => a - b) };
    }
    case "audience": {
      const leader = guess(QUIZ_JOKER_CHANCES.audience);
      const shares = audienceShares(open, leader, random);
      return { ...hints, audience: question.answers.map((_, i) => shares.get(i) ?? null) };
    }
    case "phone": {
      const { min, max } = QUIZ_PHONE_CONFIDENCE;
      const answer = guess(QUIZ_JOKER_CHANCES.phone);
      return { ...hints, phone: { answer, confidence: randomInt(random, min, max) } };
    }
    case "expert":
      return { ...hints, expert: guess(QUIZ_JOKER_CHANCES.expert) };
  }
}

/**
 * Whole percents that add up to 100, with `leader` ahead of all others. The others share the rest
 * by weights from 1 to 2, so none of them gets more than half of it.
 */
function audienceShares(open: number[], leader: number, random: Random): Map<number, number> {
  const { min, max } = open.length === 2 ? QUIZ_AUDIENCE_LEAD.two : QUIZ_AUDIENCE_LEAD.four;
  const lead = randomInt(random, min, max);
  const others = open.filter((index) => index !== leader);
  const weights = others.map(() => 1 + random());
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const shares = new Map<number, number>();
  let left = 100 - lead;
  others.forEach((index, position) => {
    // The last one takes what rounding down left over.
    const share =
      position === others.length - 1
        ? left
        : Math.floor(((100 - lead) * weights[position]!) / total);
    shares.set(index, share);
    left -= share;
  });
  return shares.set(leader, lead);
}
