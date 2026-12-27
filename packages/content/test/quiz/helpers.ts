import type { Random } from "../../src/quiz/plain.ts";
import type { QuizQuestion } from "../../src/index.ts";
import type { QuizSourceQuestion } from "../../src/quiz/round.ts";

/** Random numbers that are the same in every run (mulberry32). */
export function seeded(seed: number): Random {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hands out these numbers one after the other, and fails when asked for more. */
export function fixed(...numbers: number[]): Random {
  return () => {
    const next = numbers.shift();
    if (next === undefined) throw new Error("no random number left");
    return next;
  };
}

export function sourceQuestions(count: number): QuizSourceQuestion[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `q${index + 1}`,
    question: `Frage ${index + 1}`,
    answers: ["A", "B", "C", "D"],
    correct: "b",
  }));
}

export function quizQuestion(name: string, changes: Partial<QuizQuestion> = {}): QuizQuestion {
  return {
    kind: "normal",
    correct: "b",
    question: { de: `Frage ${name}`, en: `Question ${name}` },
    answers: ["A", "B", "C", "D"].map((each) => ({ de: `Antwort ${each}`, en: `Answer ${each}` })),
    ...changes,
  };
}
