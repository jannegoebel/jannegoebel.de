import assert from "node:assert/strict";
import { test } from "node:test";
import type { ResumeEntry } from "../src/lib/api/internal/types.gen.ts";
import {
  type ResumeForm,
  resumeForm,
  resumeInput,
  resumeProblems,
} from "../src/lib/modules/resume-entry.ts";
import { withTags, withTypedTags } from "../src/lib/modules/tags.ts";

const ENTRY: ResumeEntry = {
  id: "a",
  kind: "education",
  organization: { name: "Beispielschule", url: "https://example.com" },
  title: { de: "Ausbildung", en: "Training" },
  tags: ["typescript"],
  start: "2018-09",
  end: "2021-07",
  logo: null,
  createdAt: "2026-12-26T10:00:00.000Z",
  updatedAt: "2026-12-26T10:00:00.000Z",
};

const form = (change: Partial<ResumeForm> = {}): ResumeForm => ({
  ...resumeForm(ENTRY),
  ...change,
});
const problems = (change: Partial<ResumeForm>) =>
  resumeProblems(form(change)).map(({ path, code }) => `${path} ${code}`);

test("an entry goes through the form unchanged", () => {
  const { id: _id, createdAt: _created, updatedAt: _updated, ...input } = ENTRY;
  assert.deepEqual(resumeInput(form()), input);
  assert.deepEqual(resumeProblems(form()), []);
  const ongoing = resumeForm({ ...ENTRY, title: null, end: null });
  assert.equal(ongoing.ongoing, true);
  assert.equal(resumeInput(ongoing).end, null);
  assert.equal(resumeInput(ongoing).title, null);
});

test("a new entry is a profession that needs an organization and its months", () => {
  const empty = resumeForm(null);
  assert.equal(empty.kind, "profession");
  assert.equal(empty.ongoing, false);
  assert.deepEqual(
    resumeProblems(empty).map(({ path, code }) => `${path} ${code}`),
    ["organization.name required", "start required", "end required"],
  );
});

test("a title is in both languages or in none", () => {
  assert.deepEqual(problems({ title: { de: "Titel", en: " " } }), ["title.en missing_en"]);
  assert.deepEqual(problems({ title: { de: "", en: "Title" } }), ["title.de missing_de"]);
  assert.deepEqual(problems({ title: { de: " ", en: "" } }), []);
});

test("months: a full year, and an end that is not before the start", () => {
  assert.deepEqual(problems({ start: { month: "01", year: "" } }), ["start required"]);
  assert.deepEqual(problems({ start: { month: "01", year: "23" } }), ["start month_invalid"]);
  assert.deepEqual(problems({ end: { month: "08", year: "2018" } }), ["end end_before_start"]);
  assert.deepEqual(problems({ end: { month: "09", year: " 2018 " } }), []);
  // "Until today" hides the end, whatever it holds.
  assert.deepEqual(problems({ end: { month: "", year: "x" }, ongoing: true }), []);
});

test("a link needs its protocol and a domain", () => {
  for (const url of ["", "https://example.com/a?b=c", "http://example.com"]) {
    assert.deepEqual(problems({ url }), [], url);
  }
  for (const url of [
    "example.com",
    "https://",
    "https://localhost",
    "javascript:alert(1)",
    "https://a b.de",
  ]) {
    assert.deepEqual(problems({ url }), ["organization.url url_invalid"], url);
  }
});

test("tags: split at commas, without #, each once", () => {
  assert.deepEqual(withTags(["React"], " #typescript, react ,, docker"), [
    "React",
    "typescript",
    "docker",
  ]);
  const typed = withTypedTags(form({ tagText: "react" }));
  assert.deepEqual(resumeInput(typed).tags, ["typescript", "react"]);
  assert.equal(typed.tagText, "");
  assert.deepEqual(problems({ tags: ["x".repeat(41)] }), ["tags tag_too_long"]);
  assert.deepEqual(problems({ tags: Array.from({ length: 21 }, (_, index) => `t${index}`) }), [
    "tags tags_too_many",
  ]);
});
