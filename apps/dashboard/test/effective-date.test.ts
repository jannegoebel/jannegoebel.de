import assert from "node:assert/strict";
import { test } from "node:test";
import { dayProblem } from "../src/lib/modules/effective-date.ts";

test("a legal text is as of a day between the last version's and today", () => {
  const range = { last: "2026-11-01", today: "2026-12-20" };
  assert.equal(dayProblem("", range), "required");
  assert.equal(dayProblem("2026-10-31", range), "before_last");
  assert.equal(dayProblem("2026-11-01", range), null);
  assert.equal(dayProblem("2026-12-20", range), null);
  assert.equal(dayProblem("2026-12-21", range), "future");
  assert.equal(dayProblem("20260-12-01", range), "future");
  assert.equal(dayProblem("12026-12-01", range), "future");
  assert.equal(dayProblem("1999-01-01", { last: null, today: "2026-12-20" }), null);
});
