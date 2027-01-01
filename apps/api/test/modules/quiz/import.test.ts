import { QUIZ_LIMITS, type QuizQuestion, writeQuizCsv, writeQuizJson } from "@jg/content";
import t from "tap";
import { createTransaction } from "../../../src/infrastructure/transaction.ts";
import { createQuizRepository } from "../../../src/modules/quiz/repository.ts";
import { createQuizService } from "../../../src/modules/quiz/service.ts";
import { moduleApp } from "../../helpers/module.ts";
import { question } from "../../helpers/quiz.ts";

const encode = (content: string | Uint8Array) => Buffer.from(content).toString("base64");
const csv = (...questions: QuizQuestion[]) => encode(writeQuizCsv(questions));

async function setUp(test: Parameters<typeof moduleApp>[0], ...existing: number[]) {
  const module = await moduleApp(test);
  for (const number of existing) await module.data("POST", "/quiz/questions", question(number));
  const before = module.purges();
  return {
    ...module,
    purges: () => module.purges() - before,
    /** The English texts, in the order they were added. */
    questions: async () =>
      (await module.data("GET", "/quiz/questions?limit=100")).questions
        .map(({ question: { en } }: QuizQuestion) => en)
        .reverse(),
  };
}

/** Rows 2 to 5: valid, exists already, without an English text, the first one again. */
const MIXED = csv(
  question(2),
  question(1),
  question(3, { question: { de: "Frage 3", en: "" } }),
  question(2),
);

t.test("the preview tells what an import would do, and saves nothing", async (t) => {
  const { data, questions, purges } = await setUp(t, 1);
  t.same(await data("POST", "/quiz/import/preview", { file: MIXED }), {
    rows: [
      { line: 2, question: { de: "Frage 2", en: "Question 2" }, problems: [], duplicate: null },
      {
        line: 3,
        question: { de: "Frage 1", en: "Question 1" },
        problems: [],
        duplicate: "existing",
      },
      {
        line: 4,
        question: { de: "Frage 3", en: "" },
        problems: [{ column: "question_en", reason: "required" }],
        duplicate: null,
      },
      { line: 5, question: { de: "Frage 2", en: "Question 2" }, problems: [], duplicate: "file" },
    ].map((row) => ({ kind: "normal", correct: "b", ...row })),
    importable: { add: 1, replace: 2 },
    existing: 1,
  });
  t.same(await questions(), ["Question 1"]);
  t.equal(purges(), 0);
});

t.test("adding keeps the questions there are and skips duplicates", async (t) => {
  const { app, data, questions, published, purges } = await setUp(t, 1);
  t.same(await data("POST", "/quiz/import", { file: MIXED, mode: "add" }), {
    imported: 1,
    deleted: 0,
  });
  t.same(await questions(), ["Question 1", "Question 2"]);
  t.equal((await published("/quiz/questions")).questions.length, 2);
  t.equal(purges(), 1);
  t.match(await app.audit.list({ limit: 1 }), { events: [{ type: "quiz.imported" }] });
});

t.test("replacing deletes the others first", async (t) => {
  const { data, questions, purges } = await setUp(t, 1, 4, 5);
  t.same(await data("POST", "/quiz/import", { file: MIXED, mode: "replace" }), {
    imported: 2,
    deleted: 3,
  });
  t.same(await questions(), ["Question 2", "Question 1"], "in the order of the file");
  t.equal(purges(), 1);
});

t.test("an import that fails halfway leaves everything as it was", async (t) => {
  const { app, questions } = await setUp(t, 1, 2);
  const repository = createQuizRepository(app.mongo.database);
  const quiz = createQuizService({
    transaction: createTransaction(app.mongo.client),
    questions: {
      ...repository,
      insert: async (documents, session) => {
        await repository.insert(documents.slice(0, 1), session);
        throw new Error("The connection is gone");
      },
    },
  });
  const file = csv(question(3), question(4));
  for (const mode of ["add", "replace"] as const) {
    await t.rejects(quiz.import({ file, mode }), { message: "The connection is gone" });
    t.same(await questions(), ["Question 1", "Question 2"], mode);
  }
});

t.test("a file nothing can be taken from changes nothing", async (t) => {
  const { answer, questions, purges, app } = await setUp(t, 1);
  const invalid = csv(question(2, { question: { de: "Frage 2", en: "" } }));
  const many = Array.from({ length: QUIZ_LIMITS.questions + 1 }, (_, index) => question(index));
  const cases: [string, string, number, string][] = [
    ["a picture", encode(Uint8Array.of(0x89, 0x50, 0x4e, 0x47)), 422, "quiz_import_unreadable"],
    ["nothing", "", 422, "quiz_import_unreadable"],
    ["only the head", csv(), 422, "quiz_import_empty"],
    ["too many questions", csv(...many), 422, "quiz_import_too_many"],
    ["too large", encode("x".repeat(QUIZ_LIMITS.fileBytes + 1)), 413, "payload_too_large"],
    ["far too large", encode("x".repeat(QUIZ_LIMITS.fileBytes * 2)), 413, "payload_too_large"],
    ["no Base64", "Frage 1", 400, "validation_failed"],
  ];
  for (const [name, file, status, message] of cases) {
    t.match(await answer("POST", "/quiz/import/preview", { file }), { status, message }, name);
    for (const mode of ["add", "replace"]) {
      t.match(await answer("POST", "/quiz/import", { file, mode }), { status, message }, name);
    }
  }

  const empty = { status: 422, message: "quiz_import_empty" };
  for (const mode of ["add", "replace"]) {
    t.same(await answer("POST", "/quiz/import", { file: invalid, mode }), empty, "no valid row");
  }
  const known = csv(question(1));
  t.same(await answer("POST", "/quiz/import", { file: known, mode: "add" }), empty, "all known");
  t.match(await answer("POST", "/quiz/import", { file: known }), { status: 400 }, "without a mode");

  t.same(await questions(), ["Question 1"]);
  t.equal(purges(), 0);
  t.same((await app.audit.list({ type: "quiz.imported", limit: 1 })).events, []);
});

t.test("a file of the largest size is read, and so is the export of a full quiz", async (t) => {
  const { data, answer, purges } = await setUp(t);
  const texts = { de: "ä".repeat(QUIZ_LIMITS.answer), en: "a".repeat(QUIZ_LIMITS.answer) };
  // Almost as long as a text may be, with umlauts throughout the German one.
  const long = (index: number) => ({
    de: `${index} `.padEnd(QUIZ_LIMITS.question, "ä"),
    en: `${index} `.padEnd(QUIZ_LIMITS.question, "a"),
  });
  const questions = Array.from({ length: QUIZ_LIMITS.questions }, (_, index) =>
    question(index, { question: long(index), answers: [texts, texts, texts, texts] }),
  );
  const content = Buffer.from(writeQuizCsv(questions));
  // Blank lines count as nothing, so they fill the file up to the limit.
  const file = Buffer.concat([content, Buffer.alloc(QUIZ_LIMITS.fileBytes - content.length, "\n")]);
  t.same(await data("POST", "/quiz/import", { file: file.toString("base64"), mode: "add" }), {
    imported: QUIZ_LIMITS.questions,
    deleted: 0,
  });
  for (const format of ["csv", "json"]) {
    const { content: exported } = await data("GET", `/quiz/export?format=${format}`);
    t.match(
      await data("POST", "/quiz/import", { file: encode(exported), mode: "replace" }),
      { imported: QUIZ_LIMITS.questions },
      format,
    );
  }

  // One more has no room, wherever it comes from.
  const before = purges();
  const full = { status: 409, message: "quiz_full" };
  const more = question(1);
  t.same(await answer("POST", "/quiz/questions", more), full);
  t.same(await answer("POST", "/quiz/import", { file: csv(more), mode: "add" }), full);
  t.equal((await data("GET", "/quiz/questions")).total, QUIZ_LIMITS.questions);
  t.equal(purges(), before);
});

t.test("export and import give the same questions, in the same order", async (t) => {
  const { data, answer, questions } = await setUp(t);
  const all = [
    question(1, { question: { de: 'Frage; mit "Zeichen"\nund Zeile', en: "Question, 1" } }),
    question(2, { kind: "obligatory", correct: "all" }),
    question(3, { correct: "d" }),
  ];
  for (const each of all) await data("POST", "/quiz/questions", each);
  for (const [format, write] of [
    ["csv", writeQuizCsv],
    ["json", writeQuizJson],
  ] as const) {
    const { content } = await data("GET", `/quiz/export?format=${format}`);
    t.equal(content, write(all), format);
    await data("POST", "/quiz/import", { file: encode(content), mode: "replace" });
    t.same(await questions(), ["Question, 1", "Question 2", "Question 3"]);
    t.equal((await data("GET", `/quiz/export?format=${format}`)).content, content);
  }
  t.match(await answer("GET", "/quiz/export?format=xlsx"), { status: 400 });
});
