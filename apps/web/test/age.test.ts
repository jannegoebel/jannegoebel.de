import assert from "node:assert/strict";
import { test } from "node:test";
import { dayOf } from "@jg/content";
import { ageOn } from "../src/lib/age.ts";

test("a year older on the birthday, not before", () => {
  assert.equal(ageOn("2026-06-14", "2000-06-15"), 25);
  assert.equal(ageOn("2026-06-15", "2000-06-15"), 26);
  assert.equal(ageOn("2026-06-16", "2000-06-15"), 26);
  assert.equal(ageOn("2026-01-01", "2000-12-31"), 25);
  assert.equal(ageOn("2026-12-31", "2000-01-01"), 26);
});

test("born on 29 February: on 1 March in a year without one", () => {
  assert.equal(ageOn("2027-02-28", "2000-02-29"), 26);
  assert.equal(ageOn("2027-03-01", "2000-02-29"), 27);
  assert.equal(ageOn("2028-02-28", "2000-02-29"), 27);
  assert.equal(ageOn("2028-02-29", "2000-02-29"), 28);
});

test("the birthday begins at midnight in Berlin, in summer and in winter", () => {
  const at = (moment: string, birthDate: string) => ageOn(dayOf(new Date(moment)), birthDate);
  assert.equal(at("2026-06-14T21:59:59Z", "2000-06-15"), 25);
  assert.equal(at("2026-06-14T22:00:00Z", "2000-06-15"), 26);
  assert.equal(at("2026-01-14T22:59:59Z", "2000-01-15"), 25);
  assert.equal(at("2026-01-14T23:00:00Z", "2000-01-15"), 26);
});
