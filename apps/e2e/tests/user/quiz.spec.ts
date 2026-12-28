import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { save, saveStatus } from "../../src/editor.ts";
import { DASHBOARD_URL } from "../../src/environment.ts";
import { emptyQuiz, internalApi } from "../../src/internal-api.ts";

// The quiz in the dashboard. In the user project, alone: other tests expect it to be empty.
// Real questions never stand in the repository, so these only have numbers.

const QUIZ = `${DASHBOARD_URL}/quiz`;
const COLUMNS = "kind;correct;question_de;question_en;a_de;a_en;b_de;b_en;c_de;c_en;d_de;d_en";
const ANSWERS = "eins;one;zwei;two;drei;three;vier;four";
const csv = (...rows: string[]) => ({
  name: "fragen.csv",
  mimeType: "text/csv",
  buffer: Buffer.from([COLUMNS, ...rows].join("\n")),
});
const line = (number: number) => `normal;b;Frage ${number};Question ${number};${ANSWERS}`;
const numbers = (count: number) => Array.from({ length: count }, (_, index) => index + 1);

const importQuestions = (page: Page, count: number) =>
  internalApi(page, "post", "/quiz/import", {
    file: csv(...numbers(count).map(line)).buffer.toString("base64"),
    mode: "replace",
  });

const textbox = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const search = (page: Page) => page.getByRole("searchbox", { name: "Frage suchen" });
const tab = (page: Page, field: string, name: "DE" | "EN") =>
  page.getByRole("tablist", { name: `${field}: Sprache` }).getByRole("tab", { name });
const files = (page: Page) => page.locator('input[type="file"]');
const checks = (page: Page) => page.getByRole("region", { name: "Prüfung" }).locator("tbody tr");

async function fillAnswers(page: Page, texts: string[]) {
  for (const [index, letter] of ["A", "B", "C", "D"].entries()) {
    await textbox(page, `Antwort ${letter}`).fill(texts[index]!);
  }
}

test.afterEach(({ page }) => emptyQuiz(page));

test("a question: create, check, change, delete", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectBrowserErrors(page);
  await page.goto(QUIZ);
  await expect(page.getByRole("heading", { name: "Noch keine Fragen" })).toBeVisible();
  await page.getByRole("link", { name: "Frage anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Neue Frage");
  await expect(button(page, "Speichern")).toBeDisabled();

  // The first problem gets the focus, in its language; one answer has to be right.
  await textbox(page, "Frage").fill("Frage 1");
  await fillAnswers(page, ["eins", "zwei", "drei", "vier"]);
  await tab(page, "Frage", "EN").click();
  await textbox(page, "Frage").fill("Question 1");
  await fillAnswers(page, ["one", "two", " ", "four"]);
  await tab(page, "Frage", "DE").click();
  await button(page, "Speichern").click();
  await expect(textbox(page, "Antwort C")).toBeFocused();
  await expect(textbox(page, "Antwort C")).toHaveValue(" ");
  const both = "Englische Fassung fehlt. Wähle die richtige Antwort.";
  await onEveryDevice(page, "dashboard-quiz-invalid", both, { reload: false });
  await textbox(page, "Antwort C").fill("three");
  await button(page, "Speichern").click();
  await expect(page.getByText("Wähle die richtige Antwort.")).toBeVisible();
  await expect(page.getByRole("radio", { name: "Antwort A richtig" })).toBeFocused();

  // In an obligatory question all four are right; going back brings the choice back.
  await page.getByRole("radio", { name: "Antwort B richtig" }).click();
  await expect(page.getByText("Wähle die richtige Antwort.")).toHaveCount(0);
  await page.getByRole("radio", { name: "Obligatorisch" }).click();
  await expect(page.getByRole("checkbox", { name: /^Antwort [A-D] richtig$/ })).toHaveCount(4);
  await expect(page.getByRole("checkbox", { name: "Antwort A richtig" })).toBeDisabled();
  await onEveryDevice(page, "dashboard-quiz-obligatory", "Obligatorisch", { reload: false });
  await page.getByRole("radio", { name: "Normal" }).click();
  await expect(page.getByRole("radio", { name: "Antwort B richtig" })).toBeChecked();
  await onEveryDevice(page, "dashboard-quiz-question", "Antworten", { reload: false });
  await button(page, "Speichern").click();
  await expect(page).toHaveURL(QUIZ);
  await expect(page.getByText("Frage angelegt")).toBeVisible();
  await expect(rows(page)).toHaveText(["Frage 1zwei"]);

  // Changed, it stays open; a reload shows what was saved.
  await rows(page).getByRole("link").click();
  await expect(button(page, "Speichern")).toBeDisabled();
  await page.getByRole("radio", { name: "Obligatorisch" }).click();
  await save(page);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: "Antwort A richtig" })).toBeChecked();
  const [stored] = (await internalApi(page, "get", "/quiz/questions")).questions;
  expect(stored).toMatchObject({
    kind: "obligatory",
    correct: "all",
    question: { de: "Frage 1", en: "Question 1" },
    answers: [
      { de: "eins", en: "one" },
      { de: "zwei", en: "two" },
      { de: "drei", en: "three" },
      { de: "vier", en: "four" },
    ],
  });

  // Leaving with changes asks.
  await textbox(page, "Frage").fill("Frage 2");
  await page.getByRole("link", { name: "Zurück zum Quiz" }).click();
  const leave = page.getByRole("dialog", { name: "Frage verlassen?" });
  await expect(leave).toContainText("Die Änderungen an „Frage 2“");
  await leave.getByRole("button", { name: "Verlassen" }).click();
  await expect(rows(page)).toHaveText(["Frage 1eins · zwei · drei · vierObligatorisch"]);

  // Deleting asks, and leads back to the list.
  await rows(page).getByRole("link").click();
  await button(page, "Weitere Aktionen").click();
  await page.getByRole("menuitem", { name: "Löschen" }).click();
  const remove = page.getByRole("dialog", { name: "Frage löschen?" });
  await expect(remove).toContainText("„Frage 1“ verschwindet sofort aus dem Quiz.");
  const deleted = page.url();
  await remove.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByRole("heading", { name: "Noch keine Fragen" })).toBeVisible();
  await page.goto(deleted);
  await expect(page.getByRole("alert")).toContainText("Diese Frage gibt es nicht");
  expect(errors.filter((error) => !error.includes("404"))).toEqual([]);
});

test("a question that exists already says so at its field", async ({ page }) => {
  await importQuestions(page, 2);
  await page.goto(QUIZ);
  await rows(page).first().getByRole("link").click();
  await tab(page, "Frage", "EN").click();
  await textbox(page, "Frage").fill("question 1!");
  await tab(page, "Frage", "DE").click();
  await button(page, "Speichern").click();
  await expect(page.getByText("Diese Frage gibt es schon.")).toBeVisible();
  await expect(textbox(page, "Frage")).toBeFocused();
  await expect(textbox(page, "Frage")).toHaveValue("question 1!");
  await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
});

test("the list: search, filter, more, and the way back", async ({ page }) => {
  test.setTimeout(120_000);
  await importQuestions(page, 60);
  await internalApi(page, "post", "/quiz/questions", {
    kind: "obligatory",
    correct: "all",
    question: {
      de: "Eine Frage, die so lang ist, dass sie auf dem iPhone in keine Zeile passt und deshalb umbricht",
      en: "Long question",
    },
    answers: ["a", "b", "c", "d"].map((text) => ({ de: `Antwort ${text}`, en: text })),
  });
  await page.goto(QUIZ);
  const count = page.getByRole("status").filter({ hasText: /^\d+$/ });
  await expect(count).toHaveText("61");
  await expect(rows(page)).toHaveCount(50);
  await onEveryDevice(page, "dashboard-quiz", "61");
  await button(page, "Mehr laden").click();
  await expect(rows(page)).toHaveCount(61);
  await expect(button(page, "Mehr laden")).toHaveCount(0);

  // The search reads both languages, and lives in the address with the filter.
  await search(page).fill("question 6");
  await expect(rows(page)).toHaveText(["Frage 60zwei", "Frage 6zwei"]);
  await expect(page).toHaveURL(`${QUIZ}?search=question+6`);
  await rows(page).last().getByRole("link").click();
  await expect(textbox(page, "Frage")).toHaveValue("Frage 6");
  await page.getByRole("link", { name: "Zurück zum Quiz" }).click();
  await expect(search(page)).toHaveValue("question 6");
  await expect(rows(page)).toHaveCount(2);
  await page.getByRole("combobox", { name: "Typ" }).click();
  await page.getByRole("option", { name: "Obligatorisch" }).click();
  await expect(page.getByText("Keine Einträge für diesen Filter.")).toBeVisible();
  await onEveryDevice(page, "dashboard-quiz-no-hits", "Filter zurücksetzen", { reload: false });
  await page.getByRole("link", { name: "Filter zurücksetzen" }).click();
  await expect(count).toHaveText("61");
  await expect(search(page)).toHaveValue("");
  // The sidebar's link leaves the search behind as well.
  await search(page).fill("60");
  await expect(rows(page)).toHaveCount(1);
  await page
    .getByRole("complementary", { name: "Navigation" })
    .getByRole("link", { name: "Quiz" })
    .click();
  await expect(count).toHaveText("61");
  await expect(search(page)).toHaveValue("");
  await expect(page).toHaveURL(QUIZ);
});

test("too few questions for a game, also in the modules", async ({ page }) => {
  test.setTimeout(120_000);
  await importQuestions(page, 12);
  await page.goto(QUIZ);
  await expect(page.getByText("Bis dahin zeigt die Website")).toBeVisible();
  await onEveryDevice(page, "dashboard-quiz-few", "12 von 15 Fragen");
  await page.setViewportSize(DEVICES.iphone);
  await page.goto(`${DASHBOARD_URL}/modules`);
  await onEveryDevice(page, "dashboard-modules-quiz", "12 von 15 Fragen");
  await importQuestions(page, 15);
  await page.reload();
  await expect(page.getByText("15 Fragen", { exact: true })).toBeVisible();
  await page.goto(QUIZ);
  await expect(rows(page)).toHaveCount(15);
  await expect(page.getByText("Bis dahin zeigt die Website")).toHaveCount(0);
});

test("import: check, add, replace, and export again", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectBrowserErrors(page);
  await importQuestions(page, 1);
  await page.goto(QUIZ);
  await button(page, "Weitere Aktionen").click();
  await page.getByRole("menuitem", { name: "Importieren" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Quiz importieren");
  await onEveryDevice(
    page,
    "dashboard-quiz-import-empty",
    "CSV oder JSON · bis 8 MB · höchstens 2.000 Fragen",
  );

  // The example is a file that an import reads.
  const [example] = await Promise.all([
    page.waitForEvent("download"),
    button(page, "Beispiel-CSV").click(),
  ]);
  expect(example.suggestedFilename()).toBe("quiz-beispiel.csv");
  await files(page).setInputFiles(await example.path());
  // Its first question exists already.
  await expect(checks(page)).toHaveCount(2);

  // What cannot be read leaves the way open for another file.
  await files(page).setInputFiles({ ...csv(), buffer: Buffer.from("kein csv") });
  const problem = page.getByRole("main").getByRole("alert");
  await expect(problem).toHaveText("Die Datei ließ sich nicht als CSV oder JSON lesen.");
  await files(page).setInputFiles(csv());
  await expect(problem).toHaveText("Die Datei enthält keine Fragen.");
  await files(page).setInputFiles({ ...csv(), buffer: Buffer.alloc(8_040_000, "x") });
  await expect(problem).toHaveText("Die Datei ist 8,1 MB groß, erlaubt sind 8 MB.");
  await onEveryDevice(page, "dashboard-quiz-import-failed", "Quiz importieren", { reload: false });

  await files(page).setInputFiles(
    csv(
      line(2),
      line(1),
      `normal;d;Frage 3;;${ANSWERS}`,
      `quatsch;c;Frage 4;Question 4;${ANSWERS}`,
      `obligatory;all;Frage 5;Question 5;${ANSWERS}`,
      "normal;all;Frage 6;Question 6;eins;one;zwei;;drei;three;vier;four",
      line(2),
    ),
  );
  await expect(page.getByText("7 Zeilen erkannt")).toBeVisible();
  await expect(checks(page)).toHaveText([
    "2GültigNormalFrage 2Question 2B",
    "3Duplikat, wird übersprungenNormalFrage 1Question 1B",
    "4Englische Fassung fehltNormalFrage 3–D",
    "5Typ unbekanntquatschFrage 4Question 4C",
    "6GültigObligatorischFrage 5Question 5A–D",
    /^7.*Antwort B \(EN\) fehlt.*NormalFrage 6Question 6A–D$/,
    "8Duplikat, wird übersprungenNormalFrage 2Question 2B",
  ]);
  await expect(page.getByText("2 gültig", { exact: true })).toBeVisible();
  await expect(page.getByText("2 Duplikate", { exact: true })).toBeVisible();
  await expect(page.getByText("3 Fehler", { exact: true })).toBeVisible();
  await onEveryDevice(page, "dashboard-quiz-import", "7 Zeilen erkannt", { reload: false });

  // Replacing takes over what only existed before; it asks, because it deletes.
  await page.getByRole("radio", { name: "Ersetzen" }).click();
  await expect(checks(page).nth(1)).toContainText("Gültig");
  await expect(checks(page).last()).toContainText("Duplikat, wird übersprungen");
  await button(page, "3 Fragen übernehmen").click();
  const replace = page.getByRole("dialog", { name: "1 Frage ersetzen?" });
  await expect(replace).toContainText(
    "Die bestehende Frage wird gelöscht, 3 aus der Datei kommen dazu.",
  );
  await expect(replace.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  await onEveryDevice(page, "dashboard-quiz-replace", "1 Frage ersetzen?", {
    reload: false,
    settled: () => expect(replace).toHaveCSS("opacity", "1"),
  });
  await replace.getByRole("button", { name: "Abbrechen" }).click();
  await page.getByRole("radio", { name: "Ergänzen" }).click();
  await button(page, "2 Fragen übernehmen").click();
  await expect(page).toHaveURL(QUIZ);
  await expect(page.getByText("2 Fragen übernommen")).toBeVisible();
  await expect(rows(page)).toHaveCount(3);

  // What the export writes, an import with "replace" reads again.
  await button(page, "Weitere Aktionen").click();
  const [exported] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Als CSV exportieren" }).click(),
  ]);
  expect(exported.suggestedFilename()).toBe("quiz.csv");
  const file = await exported.path();
  const text = await readFile(file, "utf8");
  expect(text.startsWith(`\uFEFF${COLUMNS}\r\n`)).toBe(true);
  await button(page, "Weitere Aktionen").click();
  const [json] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "Als JSON exportieren" }).click(),
  ]);
  expect(JSON.parse(await readFile(await json.path(), "utf8"))).toHaveLength(3);
  await page.goto(`${QUIZ}/import`);
  await files(page).setInputFiles(file);
  await expect(button(page, "0 Fragen übernehmen")).toBeDisabled();
  await page.getByRole("radio", { name: "Ersetzen" }).click();
  await button(page, "3 Fragen übernehmen").click();
  await page.getByRole("dialog").getByRole("button", { name: "Ersetzen" }).click();
  await expect(page.getByText("3 Fragen übernommen")).toBeVisible();
  const again = await internalApi(page, "get", "/quiz/export?format=csv");
  expect(again.content).toBe(text);
  // The browser itself logs the files the API refused.
  expect(errors.filter((error) => !error.includes("422"))).toEqual([]);
});

test("a check that takes long can be cancelled", async ({ page }) => {
  await page.route("**/internal/v1/quiz/import/preview", () => {});
  await page.goto(`${QUIZ}/import`);
  await files(page).setInputFiles(csv(line(1)));
  await expect(page.getByText("Wird geprüft")).toBeVisible();
  await onEveryDevice(page, "dashboard-quiz-import-checking", "Wird geprüft", { reload: false });
  await button(page, "Abbrechen").click();
  await expect(page.getByText("Datei hierher ziehen oder")).toBeVisible();
  await page.unroute("**/internal/v1/quiz/import/preview");
  await files(page).setInputFiles(csv(line(1)));
  await button(page, "1 Frage übernehmen").click();
  await expect(page.getByText("1 Frage übernommen")).toBeVisible();
});

test("a failed list says so and loads again", async ({ page }) => {
  await page.route("**/internal/v1/quiz/questions**", (route) => route.abort());
  await page.goto(QUIZ);
  await expect(page.getByRole("alert")).toContainText("Die Fragen ließen sich nicht laden", {
    timeout: 10_000,
  });
  await page.unroute("**/internal/v1/quiz/questions**");
  await button(page, "Nochmal versuchen").click();
  await expect(page.getByRole("heading", { name: "Noch keine Fragen" })).toBeVisible();
});
