import assert from "node:assert/strict";
import { test } from "node:test";
import { drawRound, QUIZ_LEVELS } from "../../src/quiz/plain.ts";
import { seeded, sourceQuestions } from "./helpers.ts";

test("a round has 15 different questions, and there is none with fewer", () => {
  assert.equal(drawRound(sourceQuestions(QUIZ_LEVELS - 1), seeded(1)), null);
  const round = drawRound(sourceQuestions(40), seeded(1))!;
  assert.equal(round.length, QUIZ_LEVELS);
  assert.equal(new Set(round.map(({ id }) => id)).size, QUIZ_LEVELS);
});

test("answers are shuffled and keep what is right", () => {
  const places = new Set<number>();
  for (let seed = 0; seed < 20; seed++) {
    for (const question of drawRound(sourceQuestions(QUIZ_LEVELS), seeded(seed))!) {
      assert.deepEqual(question.answers.map(({ text }) => text).sort(), ["A", "B", "C", "D"]);
      const right = question.answers.filter((answer) => answer.right);
      assert.deepEqual(right, [{ text: "B", right: true }]);
      places.add(question.answers.findIndex((answer) => answer.right));
    }
  }
  assert.equal(places.size, 4);
});

test("a question with four right answers does not say so", () => {
  const questions = sourceQuestions(QUIZ_LEVELS).map((question) => ({
    ...question,
    kind: "obligatory",
    correct: "all" as const,
  }));
  for (const question of drawRound(questions, seeded(1))!) {
    assert.ok(question.answers.every(({ right }) => right));
    assert.deepEqual(Object.keys(question).sort(), ["answers", "id", "question"]);
  }
});

test("questions of the last round come back only when there are too few others", () => {
  const all = sourceQuestions(30);
  const first = drawRound(all, seeded(1))!.map(({ id }) => id);
  const second = drawRound(all, seeded(2), first)!.map(({ id }) => id);
  assert.deepEqual(
    second.filter((id) => first.includes(id)),
    [],
  );

  const few = sourceQuestions(20);
  const last = drawRound(few, seeded(3))!.map(({ id }) => id);
  const next = drawRound(few, seeded(4), last)!.map(({ id }) => id);
  assert.equal(next.filter((id) => !last.includes(id)).length, 5);
  // The repeated ones are mixed in and not all at the end.
  assert.ok(last.includes(next[0]!) || last.includes(next[1]!) || last.includes(next[2]!));
});
