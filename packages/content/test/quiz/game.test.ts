import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentQuestion,
  drawRound,
  newGame,
  NO_HINTS,
  playQuiz,
  QUIZ_LEVELS,
  type QuizAction,
  type QuizGame,
  type RoundQuestion,
  safetyLevel,
} from "../../src/quiz/plain.ts";
import { seeded, sourceQuestions } from "./helpers.ts";

const random = seeded(11);
const ROUND = drawRound(sourceQuestions(20), random)!;
const OTHER = drawRound(sourceQuestions(20), random)!;

type Playing = Exclude<QuizGame, { stage: "intro" | "over" }>;

const play = (game: QuizGame, ...actions: QuizAction[]) => actions.reduce(playQuiz, game);
const answerOf = (question: RoundQuestion, right: boolean) =>
  question.answers.findIndex((answer) => answer.right === right);

/** Answers the current question and goes on. */
function answer(game: QuizGame, right: boolean): QuizGame {
  const chosen = answerOf(currentQuestion(game as Playing), right);
  return play(
    game,
    { type: "choose", answer: chosen },
    { type: "lock" },
    { type: "reveal" },
    { type: "next" },
  );
}

/** A game at the question of `level`. */
function at(level: number): QuizGame {
  let game = play(newGame(ROUND), { type: "start" });
  for (let passed = 1; passed < level; passed++) game = answer(game, true);
  return game;
}

const question = at(1);
const chosen = play(question, { type: "choose", answer: 1 });
const locked = play(chosen, { type: "lock" });
const revealed = play(locked, { type: "reveal" });
const over = play(question, { type: "quit" });
const STAGES: Record<string, QuizGame> = {
  intro: newGame(ROUND),
  question,
  chosen,
  locked,
  revealed,
  over,
};
const ACTIONS: QuizAction[] = [
  { type: "start" },
  { type: "choose", answer: 0 },
  { type: "joker", joker: "expert", random },
  { type: "lock" },
  { type: "reveal" },
  { type: "next" },
  { type: "quit" },
  { type: "restart", round: OTHER },
];
/** Where each action leads; what is not listed must not do anything. */
const ALLOWED: Record<string, Partial<Record<QuizAction["type"], QuizGame["stage"]>>> = {
  intro: { start: "question" },
  question: { choose: "question", joker: "question", quit: "over" },
  chosen: { choose: "question", joker: "question", lock: "locked", quit: "over" },
  locked: { reveal: "revealed" },
  revealed: { next: "question" },
  over: { restart: "question" },
};

for (const [name, game] of Object.entries(STAGES)) {
  for (const action of ACTIONS) {
    const stage = ALLOWED[name]![action.type];
    test(`${name}: ${action.type} ${stage ? `leads to ${stage}` : "does nothing"}`, () => {
      const from =
        name === "revealed"
          ? play(
              question,
              { type: "choose", answer: answerOf(currentQuestion(question as Playing), true) },
              { type: "lock" },
              { type: "reveal" },
            )
          : game;
      const next = playQuiz(from, action);
      if (stage) {
        assert.equal(next.stage, stage);
        assert.notEqual(next, from);
      } else assert.equal(next, from);
    });
  }
}

test("whoever answers all 15 wins", () => {
  const last = at(QUIZ_LEVELS);
  assert.equal(last.stage === "question" && last.level, QUIZ_LEVELS);
  const end = answer(last, true);
  assert.deepEqual(end, { stage: "over", result: "won", level: QUIZ_LEVELS, round: ROUND });
});

test("a wrong answer leads back to the last safety level", () => {
  for (const [level, kept] of [
    [1, 0],
    [5, 0],
    [6, 5],
    [10, 5],
    [11, 10],
    [15, 10],
  ] as const) {
    const end = answer(at(level), false);
    assert.deepEqual(end, { stage: "over", result: "lost", level: kept, round: ROUND }, `${level}`);
  }
  assert.deepEqual([0, 4, 5, 9, 10, 14].map(safetyLevel), [0, 0, 5, 5, 10, 10]);
});

test("quitting keeps the last level that was passed", () => {
  for (const level of [1, 8, 15]) {
    const end = playQuiz(at(level), { type: "quit" });
    assert.deepEqual(end, { stage: "over", result: "quit", level: level - 1, round: ROUND });
  }
});

test("an answer can be changed until it is locked", () => {
  const game = play(question, { type: "choose", answer: 1 }, { type: "choose", answer: 3 });
  assert.equal(game.stage === "question" && game.chosen, 3);
  assert.equal(playQuiz(game, { type: "choose", answer: 4 }), game);
  const final = playQuiz(game, { type: "lock" });
  assert.equal(final.stage === "locked" && final.chosen, 3);
});

test("the reveal says whether the locked answer is right", () => {
  for (const right of [true, false]) {
    const answers = currentQuestion(question as Playing);
    const game = play(
      question,
      { type: "choose", answer: answerOf(answers, right) },
      { type: "lock" },
      { type: "reveal" },
    );
    assert.equal(game.stage === "revealed" && game.right, right);
  }
});

test("a joker works once per round, several work on one question", () => {
  const expert: QuizAction = { type: "joker", joker: "expert", random };
  const phone: QuizAction = { type: "joker", joker: "phone", random };
  const asked = play(question, expert, phone);
  assert.ok(asked.stage === "question");
  assert.deepEqual(asked.used, ["expert", "phone"]);
  assert.ok(asked.hints.expert !== null && asked.hints.phone !== null);
  assert.equal(playQuiz(asked, expert), asked);

  // The hints go with the question, the joker stays used.
  const next = answer(asked, true);
  assert.ok(next.stage === "question");
  assert.deepEqual(next.hints, NO_HINTS);
  assert.equal(playQuiz(next, phone), next);

  const again = play(next, { type: "quit" }, { type: "restart", round: OTHER });
  assert.ok(again.stage === "question");
  assert.deepEqual([again.level, again.used, again.round], [1, [], OTHER]);
});

test("a struck answer cannot be chosen, and is no longer chosen", () => {
  const fifty: QuizAction = { type: "joker", joker: "fifty", random };
  const asked = playQuiz(question, fifty);
  assert.ok(asked.stage === "question");
  const [struck] = asked.hints.struck;
  assert.equal(playQuiz(asked, { type: "choose", answer: struck! }), asked);

  const right = answerOf(currentQuestion(question as Playing), true);
  const kept = play(question, { type: "choose", answer: right }, fifty);
  assert.equal(kept.stage === "question" && kept.chosen, right);
  const outcomes = new Set<number | null>();
  const wrong = answerOf(currentQuestion(question as Playing), false);
  for (let seed = 0; seed < 20; seed++) {
    const game = play(
      question,
      { type: "choose", answer: wrong },
      { type: "joker", joker: "fifty", random: seeded(seed) },
    );
    assert.ok(game.stage === "question");
    assert.equal(game.chosen, game.hints.struck.includes(wrong) ? null : wrong);
    outcomes.add(game.chosen);
  }
  assert.deepEqual(outcomes, new Set([null, wrong]));
});
