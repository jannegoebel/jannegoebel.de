import assert from "node:assert/strict";
import { test } from "node:test";
import {
  questionsToImport,
  QUIZ_COLUMNS,
  QUIZ_EXAMPLE,
  QUIZ_LIMITS,
  type QuizFile,
  type QuizQuestion,
  QuizQuestionSchema,
  quizQuestionKeys,
  type QuizRow,
  readQuizFile,
  writeQuizCsv,
  writeQuizJson,
} from "../../src/index.ts";
import * as everything from "../../src/index.ts";
import * as quiz from "../../src/quiz/plain.ts";
import { quizQuestion } from "./helpers.ts";

const bytes = (text: string) => new TextEncoder().encode(text);
const HEAD = QUIZ_COLUMNS.join(";");
const REST = "Antwort A;Answer A;Antwort B;Answer B;Antwort C;Answer C;Antwort D;Answer D";

function rowsOf(file: QuizFile): QuizRow[] {
  assert.ok(file.ok, JSON.stringify(file));
  return file.rows;
}
const readRows = (text: string) => rowsOf(readQuizFile(bytes(text)));
const readQuestions = (text: string) => questionsToImport(readRows(text), "add");
const reasonOf = (file: QuizFile) => (file.ok ? null : file.reason);

/** Everything that could break a CSV. */
const TRICKY: QuizQuestion[] = [
  quizQuestion("1"),
  quizQuestion("2", { kind: "obligatory", correct: "all" }),
  quizQuestion("3", {
    question: { de: 'Größe „ß“; oder "Maß"?', en: 'Line one\nline two, "quoted"' },
    answers: [
      { de: "'1984", en: "1984" },
      { de: '"', en: '""' },
      { de: "a;b;c", en: "a,b\tc" },
      { de: "=1+1", en: "–" },
    ],
  }),
];

test("export and import give the same questions", () => {
  assert.deepEqual(readQuestions(writeQuizCsv(TRICKY)), TRICKY);
  assert.deepEqual(readQuestions(writeQuizJson(TRICKY)), TRICKY);
  assert.deepEqual(readQuestions(writeQuizCsv(QUIZ_EXAMPLE)), QUIZ_EXAMPLE);
});

test("the export opens in a German Excel", () => {
  assert.equal(
    writeQuizCsv([quizQuestion("1")]),
    `\uFEFF${HEAD}\r\nnormal;b;Frage 1;Question 1;${REST}\r\n`,
  );
});

test("a file from Excel is read", () => {
  // Empty columns and rows at the edges, capitals by autocorrection, a line break in a cell.
  const text = `\uFEFF${HEAD.toUpperCase()};;\r\nNormal;B;"Frage\n1";Question 1;${REST};;\r\n;;;\r\nnormal;x;Frage 2;Question 2;${REST};;\r\n`;
  const rows = readRows(text);
  assert.equal(rows[0]!.question?.question.de, "Frage\n1");
  assert.deepEqual(
    rows.map(({ line, problems }) => [line, problems]),
    [
      [2, []],
      [4, [{ column: "correct", reason: "invalid" }]],
    ],
  );
  // Excel's plain "CSV" is not UTF-8.
  const old = Uint8Array.from(`${HEAD}\r\nnormal;b;Größe?;Size?;${REST}`, (c) => c.charCodeAt(0));
  assert.equal(rowsOf(readQuizFile(old))[0]!.question?.question.de, "Größe?");
});

test("a file from Numbers is read: commas, plain line breaks, any order of columns", () => {
  const cells = { ...JSON.parse(writeQuizJson([quizQuestion("1, 2")]))[0], note: "egal" };
  const names = Object.keys(cells).toReversed();
  const line = names.map((name) => `"${cells[name]}"`).join(",");
  for (const end of ["\n", "\r"]) {
    assert.deepEqual(readQuestions(`${names.join(",")}${end}${line}`), [quizQuestion("1, 2")]);
  }
  const tabs = `${HEAD}\nnormal;b;Frage 1;Question 1;${REST}`.replaceAll(";", "\t");
  assert.deepEqual(readQuestions(tabs), [quizQuestion("1")]);
});

test("a row says everything that is wrong with it", () => {
  const long = "a".repeat(QUIZ_LIMITS.question + 1);
  const problems = (line: string) => readRows(`${HEAD}\n${line}`)[0]!.problems;
  assert.deepEqual(problems(`normal;b;Frage;;${REST}`), [
    { column: "question_en", reason: "required" },
  ]);
  assert.deepEqual(problems(`selten;e;${long}; ;;Answer A`), [
    { column: "kind", reason: "invalid" },
    { column: "correct", reason: "invalid" },
    { column: "question_de", reason: "too_long" },
    { column: "question_en", reason: "required" },
    { column: "a_de", reason: "required" },
    ...["b_de", "b_en", "c_de", "c_en", "d_de", "d_en"].map((column) => ({
      column,
      reason: "required",
    })),
  ]);
  assert.deepEqual(problems(`;;Frage;Question;${REST}`), [
    { column: "kind", reason: "required" },
    { column: "correct", reason: "required" },
  ]);
  for (const line of ["normal;all", "obligatory;a"]) {
    assert.deepEqual(problems(`${line};Frage;Question;${REST}`), [
      { column: "correct", reason: "mismatch" },
    ]);
  }
  // A semicolon in a text without quotes.
  assert.deepEqual(problems(`normal;b;Frage;Question;${REST};E`), [
    { column: null, reason: "extra_cells" },
  ]);
});

test("a JSON file may hold numbers; anything else counts as empty", () => {
  const [cells] = JSON.parse(writeQuizJson([quizQuestion("1")]));
  const rows = readRows(JSON.stringify([{ ...cells, a_de: 1984 }, { ...cells, a_de: {} }, null]));
  assert.equal(rows[0]!.question?.answers[0]!.de, "1984");
  assert.deepEqual(rows[1]!.problems, [{ column: "a_de", reason: "required" }]);
  assert.deepEqual([rows[2]!.line, rows[2]!.problems.length], [3, QUIZ_COLUMNS.length]);
});

test("a file that cannot be used says why", () => {
  const reason = (text: string) => reasonOf(readQuizFile(bytes(text)));
  for (const text of [
    "",
    "hallo",
    "kind;correct\nnormal;b",
    "[{",
    '{"kind":"normal"}',
    "\0\u0001",
  ]) {
    assert.equal(reason(text), "unreadable", text);
  }
  assert.equal(reason(`${HEAD}\nnormal;b;"Frage;Question;${REST}`), "unreadable");
  assert.equal(reason(`"${HEAD}`), "unreadable");
  for (const text of [HEAD, `${HEAD}\n;;;\n`, "[]"]) assert.equal(reason(text), "empty", text);

  const many = Array.from({ length: QUIZ_LIMITS.fileQuestions }, (_, index) =>
    quizQuestion(String(index)),
  );
  assert.equal(readQuestions(writeQuizCsv(many)).length, QUIZ_LIMITS.fileQuestions);
  assert.equal(reason(writeQuizCsv([...many, quizQuestion("x")])), "too_many");
});

test("duplicates are found in the file and among the existing questions", () => {
  const file = writeQuizCsv([
    quizQuestion("1"),
    quizQuestion("2", { question: { de: " frage:  1 ", en: "Other" } }),
    // Same English text as the row above, which is not taken over itself.
    quizQuestion("3", { question: { de: "Frage 3", en: "Other" } }),
    quizQuestion("4", { question: { de: "Frage 4", en: "QUESTION 9?" } }),
    quizQuestion("5"),
    quizQuestion("6", { correct: "all" }),
    quizQuestion("6"),
  ]);
  const existing = [
    { de: "Frage 9", en: "Question 9" },
    { de: "Frage 5!", en: "Question 5!" },
  ];
  const rows = rowsOf(readQuizFile(bytes(file), existing));
  assert.deepEqual(
    rows.map(({ duplicate }) => duplicate),
    [null, "file", null, "existing", "existing", null, null],
  );
  const names = (mode: "add" | "replace") =>
    questionsToImport(rows, mode).map(({ question }) => question.de);
  assert.deepEqual(names("add"), ["Frage 1", "Frage 3", "Frage 6"]);
  assert.deepEqual(names("replace"), ["Frage 1", "Frage 3", "Frage 4", "Frage 5", "Frage 6"]);
});

test("the key of a question ignores case, punctuation and spaces", () => {
  const key = (de: string) => quizQuestionKeys({ de, en: "" }).de;
  assert.equal(key("  Wer – hat\n„GEFRAGT“?"), "wer hat gefragt");
  // The same letters, composed and decomposed.
  assert.equal(key("Größe"), key("Gro\u0308ße"));
  assert.notEqual(key("???"), key("!!!"));
});

test("a saved question has everything, trimmed", () => {
  const question = quizQuestion("1");
  assert.deepEqual(
    QuizQuestionSchema.parse({ ...question, question: { de: " Frage 1 ", en: "Question 1\n" } }),
    question,
  );
  assert.ok(!QuizQuestionSchema.safeParse({ ...question, answers: [] }).success);
  const mismatch = QuizQuestionSchema.safeParse({ ...question, correct: "all" });
  assert.deepEqual(
    mismatch.error?.issues.map(({ path, message }) => [path, message]),
    [[["correct"], "correct_mismatch"]],
  );
});

test("the entry without zod hands out the same values as the package", () => {
  const shared = Object.entries({ ...quiz }).filter(([name]) => name in everything);
  assert.ok(shared.some(([name]) => name === "QUIZ_KINDS"));
  assert.ok(shared.some(([name]) => name === "writeQuizCsv"));
  for (const [name, value] of shared) {
    assert.equal(value, (everything as Record<string, unknown>)[name], name);
  }
});
