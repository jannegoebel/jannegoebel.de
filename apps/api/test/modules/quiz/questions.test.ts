import t from "tap";
import { createTransaction } from "../../../src/infrastructure/transaction.ts";
import { createQuizRepository } from "../../../src/modules/quiz/repository.ts";
import { createQuizService } from "../../../src/modules/quiz/service.ts";
import { moduleApp } from "../../helpers/module.ts";
import { question } from "../../helpers/quiz.ts";

type Question = ReturnType<typeof question> & { id: string };
const names = (questions: Question[]) => questions.map(({ question: { en } }) => en);

t.test("a question is saved, shown at once, replaced and deleted", async (t) => {
  const { data, answer, published, purges, audited } = await moduleApp(t);
  const created = await data("POST", "/quiz/questions", question(1));
  t.match(created, question(1));
  t.notOk("keys" in created, "how duplicates are found is nobody's business");
  t.same(await data("GET", `/quiz/questions/${created.id}`), created);

  const { kind: _, ...shown } = question(1);
  t.same(await published("/quiz/questions"), { questions: [{ id: created.id, ...shown }] });

  const changes = question(2, { kind: "obligatory", correct: "all" });
  const updated = await data("PUT", `/quiz/questions/${created.id}`, changes);
  t.match(updated, { ...changes, id: created.id, createdAt: created.createdAt });
  t.same(await data("GET", `/quiz/questions/${created.id}`), updated);

  await data("DELETE", `/quiz/questions/${created.id}`);
  t.same(await data("GET", "/quiz/questions"), { questions: [], next: null, found: 0, total: 0 });
  t.same(await published("/quiz/questions"), { questions: [] });
  t.equal(purges(), 3, "every change empties the website's cache");
  t.same(await audited(), ["quiz_question.deleted"], "only deleting is worth the log");

  for (const id of [created.id, "nonsense"]) {
    const missing = { status: 404, message: "quiz_question_not_found" };
    t.same(await answer("GET", `/quiz/questions/${id}`), missing);
    t.same(await answer("PUT", `/quiz/questions/${id}`, question(1)), missing);
    t.same(await answer("DELETE", `/quiz/questions/${id}`), missing);
  }
  t.equal(purges(), 3, "a refused change does not");
});

t.test("half a question is refused, and the issue names the field", async (t) => {
  const { data, answer, purges } = await moduleApp(t);
  const { answers } = question(1);
  const cases: [string, object, string, string?][] = [
    ["no kind", { kind: undefined }, "kind"],
    ["one language", { question: { de: "Frage", en: " " } }, "question.en", "required"],
    [
      "an answer in one language",
      { answers: [{ de: "", en: "Answer" }, ...answers.slice(1)] },
      "answers.0.de",
      "required",
    ],
    ["three answers", { answers: answers.slice(1) }, "answers"],
    ["no right answer", { correct: null }, "correct"],
    ["four right answers of a normal question", { correct: "all" }, "correct", "correct_mismatch"],
    ["one of an obligatory question", { kind: "obligatory" }, "correct", "correct_mismatch"],
  ];
  for (const [name, changes, path, code] of cases) {
    t.match(
      await answer("POST", "/quiz/questions", { ...question(1), ...changes }),
      { status: 400, message: "validation_failed", issues: [{ path, ...(code && { code }) }] },
      name,
    );
  }
  t.equal((await data("GET", "/quiz/questions")).total, 0);
  t.equal(purges(), 0);
});

t.test("a question that reads the same in one language is refused", async (t) => {
  const { data, answer } = await moduleApp(t);
  await data("POST", "/quiz/questions", question(1));
  const other = await data("POST", "/quiz/questions", question(2));
  const same = (language: string) => ({
    status: 409,
    message: "quiz_question_duplicate",
    issues: [{ path: `question.${language}`, code: "quiz_question_duplicate" }],
  });
  const german = question(3, { question: { de: "frage  1?", en: "Something else" } });
  const english = question(3, { question: { de: "Etwas anderes", en: "QUESTION 1!" } });
  t.same(await answer("POST", "/quiz/questions", german), same("de"));
  t.same(await answer("POST", "/quiz/questions", english), same("en"));
  t.same(await answer("PUT", `/quiz/questions/${other.id}`, german), same("de"));
  t.same(await data("GET", `/quiz/questions/${other.id}`), other, "and changes nothing");

  const itself = question(2, { question: { de: "FRAGE 2", en: "Question 2" } });
  t.match(await data("PUT", `/quiz/questions/${other.id}`, itself), itself, "but not by itself");
});

t.test("another failure while saving is not taken for a duplicate", async (t) => {
  const { app } = await moduleApp(t);
  const quiz = createQuizService({
    transaction: createTransaction(app.mongo.client),
    questions: {
      ...createQuizRepository(app.mongo.database),
      insert: async () => {
        throw new Error("The connection is gone");
      },
    },
  });
  await t.rejects(quiz.create(question(1)), { message: "The connection is gone" });
});

t.test("the list goes page by page, newest first", async (t) => {
  const { data, answer } = await moduleApp(t);
  for (const number of [1, 2, 3, 4, 5]) await data("POST", "/quiz/questions", question(number));
  const first = await data("GET", "/quiz/questions?limit=2");
  t.match(first, { found: 5, total: 5 });
  t.same(names(first.questions), ["Question 5", "Question 4"]);
  const second = await data("GET", `/quiz/questions?limit=2&before=${first.next}`);
  t.same(names(second.questions), ["Question 3", "Question 2"]);
  t.equal(second.found, 5, "of all pages");
  const last = await data("GET", `/quiz/questions?limit=2&before=${second.next}`);
  t.same(names(last.questions), ["Question 1"]);
  t.equal(last.next, null);
  t.match(await answer("GET", "/quiz/questions?limit=101"), { status: 400 });
});

t.test("search reads question and answers in both languages, as plain text", async (t) => {
  const { data } = await moduleApp(t);
  const answers = [...question(2).answers.slice(1), { de: "Über 1.5 (oder?)", en: "Fjord" }];
  await data("POST", "/quiz/questions", question(1));
  await data("POST", "/quiz/questions", question(2, { answers }));
  await data("POST", "/quiz/questions", question(3, { kind: "obligatory", correct: "all" }));
  const search = async (query: Record<string, string>) => {
    const page = await data("GET", `/quiz/questions?${new URLSearchParams(query)}`);
    t.equal(page.found, page.questions.length);
    t.equal(page.total, 3);
    return names(page.questions);
  };
  t.same(await search({ search: "FRAGE 1" }), ["Question 1"]);
  t.same(await search({ search: " question 3 " }), ["Question 3"]);
  t.same(await search({ search: "fjord" }), ["Question 2"]);
  t.same(await search({ search: "ÜBER" }), ["Question 2"]);
  t.same(await search({ search: "1.5 (oder?)" }), ["Question 2"]);
  t.same(await search({ search: "1x5" }), []);
  t.same(await search({ search: ".*" }), []);
  t.same(await search({ search: "\\" }), []);
  t.same(await search({ kind: "obligatory" }), ["Question 3"]);
  t.same(await search({ kind: "normal", search: "frage" }), ["Question 2", "Question 1"]);
  t.equal((await search({ search: "" })).length, 3);
});
