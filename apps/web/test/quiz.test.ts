import {
  newGame,
  playQuiz,
  QUIZ_LEVELS,
  type QuizAction,
  type QuizCorrect,
  type QuizGame,
  type QuizRound,
} from "@jg/content/quiz";
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRain, letRain, type Rain, type RainTheme, sparksIn } from "../src/lib/quiz-rain.ts";
import {
  answerOfKey,
  jokerNews,
  letterOf,
  revealNews,
  roundIn,
  roundUrl,
  sparksOf,
} from "../src/lib/quiz.ts";

/** Random numbers that are the same in every run (mulberry32). */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const questions = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    id: `q${index}`,
    correct: "b" as QuizCorrect,
    question: { de: `Frage ${index}`, en: `Question ${index}` },
    answers: ["A", "B", "C", "D"].map((each) => ({ de: `Antwort ${each}`, en: `Answer ${each}` })),
  }));

/** Every right answer is C, or all four are. */
const round = (all = false): QuizRound =>
  Array.from({ length: QUIZ_LEVELS }, (_, index) => ({
    id: `q${index}`,
    question: `Frage ${index}`,
    answers: [0, 1, 2, 3].map((each) => ({ text: `Antwort ${each}`, right: all || each === 2 })),
  }));
const play = (game: QuizGame, ...actions: QuizAction[]) => actions.reduce(playQuiz, game);
const answer = (index: number): QuizAction[] => [
  { type: "choose", answer: index },
  { type: "lock" },
  { type: "reveal" },
];
/** A game whose question of `level` was answered with C and shows it. */
const revealedAt = (level: number, all = false): QuizGame =>
  Array.from({ length: level }).reduce<QuizGame>(
    (game) => play(game, { type: "next" }, ...answer(2)),
    play(newGame(round(all)), { type: "start" }),
  );
const NAMES = {
  fifty: "50:50",
  phone: "Telefon",
  audience: "Publikum",
  expert: "Experte",
  right: "Richtig",
  wrong: "Falsch",
};

test("a round speaks one language and avoids the last one", () => {
  const drawn = roundIn("en", questions(30), seeded(1))!;
  assert.equal(drawn.length, QUIZ_LEVELS);
  assert.match(drawn[0]!.question, /^Question \d+$/);
  const right = drawn[0]!.answers.filter((each) => each.right).map(({ text }) => text);
  assert.deepEqual(right, ["Answer B"]);
  const last = drawn.map(({ id }) => id);
  const next = roundIn("de", questions(30), seeded(2), last)!;
  assert.match(next[0]!.question, /^Frage/);
  assert.deepEqual(
    next.filter(({ id }) => last.includes(id)),
    [],
  );
  assert.equal(roundIn("de", questions(QUIZ_LEVELS - 1), seeded(1)), null);
  const url = new URL(roundUrl("de", drawn), "https://jannegoebel.de");
  assert.equal(url.pathname, "/quiz/round");
  assert.equal(url.searchParams.get("lang"), "de");
  assert.deepEqual(url.searchParams.get("avoid")!.split(","), last);
});

test("letters and digits choose an answer, other keys do not", () => {
  assert.deepEqual(["a", "D", "1", "4"].map(answerOfKey), [0, 3, 0, 3]);
  assert.deepEqual(["e", "5", "0", "Enter", " "].map(answerOfKey), Array(5).fill(null));
  assert.equal(letterOf(2), "C");
});

test("sparks fall from level 10 on, for a right answer and at the end", () => {
  assert.equal(sparksOf(newGame(round())), 0);
  assert.equal(sparksOf(revealedAt(9)), 0);
  assert.equal(sparksOf(revealedAt(10)), 0.2);
  assert.equal(sparksOf(revealedAt(15)), 1);
  const next = play(revealedAt(10), { type: "next" });
  assert.equal(sparksOf(next), 0, "not while the next question is read");
  assert.equal(sparksOf(play(next, ...answer(0))), 0, "not for a wrong answer");
  assert.equal(sparksOf(play(next, { type: "quit" })), 0.2);
  assert.equal(sparksOf(play(revealedAt(15), { type: "next" })), 1);
});

test("a joker is announced with its name and the letters it points to", () => {
  const start = play(newGame(round()), { type: "start" });
  const ask = (joker: "fifty" | "audience" | "phone" | "expert", game = start) =>
    play(game, { type: "joker", joker, random: seeded(3) });
  assert.match(jokerNews(ask("fifty"), "fifty", NAMES), /^50:50: (A, C|B, C|C, D)$/);
  assert.match(
    jokerNews(ask("audience"), "audience", NAMES),
    /^Publikum: A \d+ %, B \d+ %, C \d+ %, D \d+ %$/,
  );
  const two = jokerNews(ask("audience", ask("fifty")), "audience", NAMES);
  assert.equal(two.match(/%/g)?.length, 2, "only the answers that are left");
  assert.match(jokerNews(ask("phone"), "phone", NAMES), /^Telefon: [A-D]$/);
  assert.match(jokerNews(ask("expert"), "expert", NAMES), /^Experte: [A-D]$/);
  assert.equal(jokerNews(revealedAt(1), "expert", NAMES), "", "gone with the question");
});

test("the reveal is announced, a wrong one with the right answer", () => {
  assert.equal(revealNews(revealedAt(1), NAMES), "Richtig");
  assert.equal(revealNews(revealedAt(1, true), NAMES), "Richtig");
  const wrong = play(newGame(round()), { type: "start" }, ...answer(0));
  assert.equal(revealNews(wrong, NAMES), "Falsch. Richtig: C, Antwort 2");
  assert.equal(revealNews(newGame(round()), NAMES), "");
});

const PAGE = { width: 1000, height: 800 };
/** Lets it rain for `seconds` and returns the most sparks at once. */
function pour(rain: Rain, theme: RainTheme, intensity: number, seconds: number): number {
  let most = 0;
  for (let time = 0; time < seconds; time += 0.05) {
    letRain(rain, theme, 0.05, intensity, PAGE);
    most = Math.max(most, rain.particles.length);
  }
  return most;
}

test("the rain falls, denser with every level, and stops growing", () => {
  const drizzle = pour(createRain(seeded(1)), "dark", 0.2, 30);
  const downpour = pour(createRain(seeded(1)), "dark", 1, 30);
  assert.ok(drizzle > 10 && downpour > drizzle * 3, `${drizzle} ${downpour}`);
  const flood = pour(createRain(seeded(1)), "light", 60, 20);
  assert.ok(flood > 1000 && flood <= 3200, `never more than the limit, but ${flood}`);
});

test("sparks start above the page and are painted in colours a canvas knows", () => {
  for (const theme of ["light", "dark"] as const) {
    const rain = createRain(seeded(5));
    assert.deepEqual(sparksIn(rain, theme), []);
    letRain(rain, theme, 0.05, 1, PAGE);
    assert.ok(rain.particles.every(({ y }) => y >= PAGE.height / 2 - 50));
    pour(rain, theme, 1, 10);
    const sparks = sparksIn(rain, theme);
    assert.ok(
      sparks.some(({ y }) => y < 0),
      "they fall",
    );
    for (const { color, alpha, size } of sparks) {
      assert.ok(
        color.every((channel) => Number.isInteger(channel) && channel >= 0 && channel <= 255),
      );
      assert.ok(alpha >= 0 && alpha <= 1 && size > 0);
    }
  }
});
