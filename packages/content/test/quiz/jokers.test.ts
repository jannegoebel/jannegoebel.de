import assert from "node:assert/strict";
import { test } from "node:test";
import {
  askJoker,
  NO_HINTS,
  QUIZ_JOKER_CHANCES,
  QUIZ_JOKERS,
  type QuizHints,
  type Random,
  type RoundQuestion,
} from "../../src/quiz/plain.ts";
import { fixed, seeded } from "./helpers.ts";

const ask = (rights: boolean[]): RoundQuestion => ({
  id: "q",
  question: "Frage",
  answers: rights.map((right, index) => ({ text: `${index}`, right })),
});
const NORMAL = ask([false, false, true, false]);
const OBLIGATORY = ask([true, true, true, true]);

/** The answer in front, which has to be alone there. */
function leader({ audience }: QuizHints): number {
  const shares = audience!.map((share) => share ?? 0);
  const most = Math.max(...shares);
  assert.equal(shares.filter((share) => share === most).length, 1, String(shares));
  return shares.indexOf(most);
}

/** How often `answerOf` names an answer, per answer, over many questions. */
function rates(answerOf: (random: Random) => number): number[] {
  const random = seeded(7);
  const counts = [0, 0, 0, 0];
  const runs = 20_000;
  for (let run = 0; run < runs; run++) counts[answerOf(random)]!++;
  return counts.map((count) => count / runs);
}

const near = (actual: number, expected: number) =>
  assert.ok(Math.abs(actual - expected) < 0.015, `${actual} is not about ${expected}`);

const ANSWERS = {
  audience: leader,
  phone: ({ phone }: QuizHints) => phone!.answer,
  expert: ({ expert }: QuizHints) => expert!,
};
const NAMING = ["audience", "phone", "expert"] as const;

test("50:50 strikes two wrong answers", () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 50; seed++) {
    const { struck } = askJoker("fifty", NORMAL, NO_HINTS, seeded(seed));
    assert.equal(struck.length, 2);
    assert.ok(!struck.includes(2));
    seen.add(struck.join());
  }
  assert.deepEqual([...seen].sort(), ["0,1", "0,3", "1,3"]);
});

test("50:50 strikes any two when all are right", () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 200; seed++) {
    seen.add(askJoker("fifty", OBLIGATORY, NO_HINTS, seeded(seed)).struck.join());
  }
  assert.equal(seen.size, 6);
});

for (const joker of NAMING) {
  test(`${joker} is right as often as planned, also after 50:50`, () => {
    const chance = QUIZ_JOKER_CHANCES[joker];
    const all = rates((random) => ANSWERS[joker](askJoker(joker, NORMAL, NO_HINTS, random)));
    near(all[2]!, chance);
    for (const wrong of [0, 1, 3]) near(all[wrong]!, (1 - chance) / 3);

    const hints = { ...NO_HINTS, struck: [0, 3] };
    const two = rates((random) => ANSWERS[joker](askJoker(joker, NORMAL, hints, random)));
    near(two[2]!, chance);
    near(two[1]!, 1 - chance);
    assert.deepEqual([two[0], two[3]], [0, 0]);
  });

  test(`${joker} names any answer when all are right`, () => {
    const all = rates((random) => ANSWERS[joker](askJoker(joker, OBLIGATORY, NO_HINTS, random)));
    for (const rate of all) near(rate, 0.25);
  });
}

test("the audience adds up to 100 and leaves out what is struck", () => {
  for (let seed = 0; seed < 500; seed++) {
    for (const struck of [[], [0, 3]]) {
      const { audience } = askJoker("audience", NORMAL, { ...NO_HINTS, struck }, seeded(seed));
      assert.equal(
        audience!.reduce<number>((sum, share) => sum + (share ?? 0), 0),
        100,
      );
      audience!.forEach((share, index) => {
        assert.equal(share === null, struck.includes(index));
        assert.ok(share === null || (Number.isInteger(share) && share > 0));
      });
    }
  }
});

test("the audience keeps its order at the edges of chance", () => {
  // Leads with the least there is, while one of the others gets the most.
  const four = askJoker("audience", NORMAL, NO_HINTS, fixed(0, 0, 0, 0.999, 0, 0));
  assert.deepEqual(four.audience, [29, 15, 40, 16]);
  const struck = { ...NO_HINTS, struck: [0, 1] };
  const two = askJoker("audience", NORMAL, struck, fixed(0.99, 0, 0, 0.5));
  assert.deepEqual(two.audience, [null, null, 45, 55]);
});

test("the phone says how sure it is, whether right or not", () => {
  const sure = (...numbers: number[]) =>
    askJoker("phone", NORMAL, NO_HINTS, fixed(...numbers)).phone;
  assert.deepEqual(sure(0, 0, 0), { answer: 2, confidence: 50 });
  assert.deepEqual(sure(0.99, 0, 0.999), { answer: 0, confidence: 95 });
});

test("each joker adds to what the others said", () => {
  const random = seeded(3);
  const hints = QUIZ_JOKERS.toReversed().reduce<QuizHints>(
    (before, joker) => askJoker(joker, NORMAL, before, random),
    NO_HINTS,
  );
  assert.equal(hints.struck.length, 2);
  assert.ok(hints.audience && hints.phone && hints.expert !== null);
  assert.deepEqual(NO_HINTS, { struck: [], audience: null, phone: null, expert: null });
});
