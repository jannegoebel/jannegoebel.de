import assert from "node:assert/strict";
import { test } from "node:test";
import type { QuizQuestion } from "../src/lib/api/internal/types.gen.ts";
import { megabytes, rowReasons, rowState } from "../src/lib/modules/quiz-import.ts";
import {
  type QuestionForm,
  questionForm,
  questionInput,
  questionProblems,
  quizFilter,
  rightAnswers,
} from "../src/lib/modules/quiz-question.ts";

const both = (text: string) => ({ de: text, en: text });
const QUESTION: QuizQuestion = {
  id: "a",
  kind: "normal",
  correct: "b",
  question: { de: "Frage", en: "Question" },
  answers: ["A", "B", "C", "D"].map(both),
  createdAt: "2026-12-27T10:00:00.000Z",
  updatedAt: "2026-12-27T10:00:00.000Z",
};
const form = (change: Partial<QuestionForm> = {}): QuestionForm => ({
  ...questionForm(QUESTION),
  ...change,
});
const problems = (value: QuestionForm) =>
  questionProblems(value).map(({ path, code }) => `${path} ${code}`);

test("a question goes through the form unchanged", () => {
  const { id: _id, createdAt: _created, updatedAt: _updated, ...input } = QUESTION;
  assert.deepEqual(questionInput(form()), input);
  assert.deepEqual(problems(form()), []);
  const all = { ...QUESTION, kind: "obligatory", correct: "all" } as const;
  assert.equal(questionInput(questionForm(all)).correct, "all");
  assert.deepEqual(problems(questionForm(all)), []);
});

test("a normal question needs a right answer, an obligatory one has four", () => {
  assert.deepEqual(problems(form({ right: null })), ["correct correct_missing"]);
  const obligatory = form({ kind: "obligatory" });
  assert.equal(questionInput(obligatory).correct, "all");
  // Going back brings the earlier choice back.
  assert.equal(questionInput({ ...obligatory, kind: "normal" }).correct, "b");
});

test("everything is needed in both languages", () => {
  assert.equal(problems(questionForm(null)).length, 11);
  const answers = [both("A"), { de: "B", en: " " }, both("C"), { de: "", en: "D" }];
  assert.deepEqual(problems(form({ question: { de: "", en: "Question" }, answers })), [
    "question.de missing_de",
    "answers.1.en missing_en",
    "answers.3.de missing_de",
  ]);
});

test("the list shows the right answers", () => {
  assert.deepEqual(rightAnswers(QUESTION), [both("B")]);
  assert.equal(rightAnswers({ ...QUESTION, correct: "all" }).length, 4);
});

test("the filter in the address", () => {
  assert.deepEqual(quizFilter({ search: " wort ", kind: "normal" }), {
    search: "wort",
    kind: "normal",
  });
  assert.deepEqual(quizFilter({ search: 1989 }), { search: "1989" });
  assert.deepEqual(quizFilter({ search: " ", kind: "other" }), {});
  assert.deepEqual(quizFilter({ search: ["a"] }), {});
  assert.equal(quizFilter({ search: "x".repeat(200) }).search?.length, 100);
});

test("a duplicate of an existing question counts when everything is replaced", () => {
  const state = (duplicate: "file" | "existing" | null, mode: "add" | "replace") =>
    rowState({ problems: [], duplicate }, mode);
  assert.equal(state(null, "add"), "valid");
  assert.equal(state("existing", "add"), "duplicate");
  assert.equal(state("existing", "replace"), "valid");
  assert.equal(state("file", "replace"), "duplicate");
  const invalid = [{ column: "kind", reason: "required" } as const];
  assert.equal(rowState({ problems: invalid, duplicate: null }, "replace"), "invalid");
});

test("the reasons of a row", () => {
  assert.deepEqual(
    rowReasons([
      { column: null, reason: "extra_cells" },
      { column: "kind", reason: "invalid" },
      { column: "correct", reason: "mismatch" },
      { column: "question_de", reason: "too_long" },
      { column: "question_en", reason: "required" },
      { column: "c_en", reason: "required" },
      { column: "d_de", reason: "too_long" },
    ]),
    [
      { code: "extra_cells" },
      { code: "kind_unknown" },
      { code: "correct_mismatch" },
      { code: "question_long", language: "de" },
      { code: "version_missing", language: "en" },
      { code: "answer_missing", letter: "c", language: "en" },
      { code: "answer_long", letter: "d", language: "de" },
    ],
  );
  const all = (["question_en", "a_en", "b_en", "c_en", "d_en"] as const).map((column) => ({
    column,
    reason: "required" as const,
  }));
  assert.deepEqual(rowReasons(all), [{ code: "version_missing", language: "en" }]);
  assert.deepEqual(
    rowReasons([
      { column: "kind", reason: "required" },
      { column: "correct", reason: "required" },
      { column: "correct", reason: "invalid" },
    ]),
    [{ code: "kind_missing" }, { code: "correct_missing" }, { code: "correct_unknown" }],
  );
});

test("megabytes are rounded up", () => {
  assert.equal(megabytes(1_000_001), 1.1);
  assert.equal(megabytes(3_000_000), 3);
});
