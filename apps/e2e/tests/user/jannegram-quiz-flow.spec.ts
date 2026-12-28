import { expect, type Locator, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { PHOTO } from "../../src/dev-image.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { DASHBOARD_URL, S3_URL, WEBSITE_URL } from "../../src/environment.ts";
import { save } from "../../src/editor.ts";
import { emptyModule, emptyQuiz } from "../../src/internal-api.ts";
import { arrives, onPhone, visit } from "../../src/visitor.ts";

// Jannegram and the quiz the whole way, as the User goes it: a file of questions becomes a round
// someone plays, a place they searched for a marker on the globe; then both change on the phone.
// The API is asked only to clean up. The places come from src/substitute-server.ts.

const QUIZ = `${WEBSITE_URL}/wer-hat-gefragt`;
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const textbox = (page: Page, name: string) => page.getByRole("textbox", { name });
const sidebar = (page: Page, name: string) =>
  page
    .getByRole("complementary", { name: "Navigation" })
    .getByRole("link", { name, exact: true })
    .click();
const toast = (page: Page, text: string) => expect(page.getByText(text)).toBeVisible();
const files = (page: Page) => page.locator('input[type="file"]');
const tab = (page: Page, field: string, name: "DE" | "EN") =>
  page.getByRole("tablist", { name: `${field}: Sprache` }).getByRole("tab", { name });
const isHydrated = (page: Page) => expect(page.locator("astro-island")).not.toHaveAttribute("ssr");

test.afterEach(async ({ page }) => {
  await emptyModule(page, "/landmarks");
  await emptyQuiz(page);
});

test("from a file of questions to a round that is won", async ({ page, browser }) => {
  test.setTimeout(300_000);
  const errors = collectBrowserErrors(page);
  // Shorter suspense.
  const visitor = await visit(browser, { reducedMotion: "reduce" });
  const site = visitor.page;
  const phone = await onPhone(browser);

  // Exactly as many as a round needs; in the last one every answer is right.
  const questions = Array.from({ length: 15 }, (_, index) => index + 1);
  const letter = (number: number) => "abcd"[number % 4]!;
  const answers = (number: number) =>
    ["a", "b", "c", "d"].flatMap((each) =>
      number === 15 || each === letter(number)
        ? [`Treffer ${number}${each}`, `Hit ${number}${each}`]
        : [`Niete ${number}${each}`, `Miss ${number}${each}`],
    );
  const csv = [
    "kind;correct;question_de;question_en;a_de;a_en;b_de;b_en;c_de;c_en;d_de;d_en",
    ...questions.map((number) =>
      [
        number === 15 ? "obligatory;all" : `normal;${letter(number)}`,
        `Frage ${number}`,
        `Question ${number}`,
        ...answers(number),
      ].join(";"),
    ),
  ].join("\r\n");

  await page.goto(DASHBOARD_URL);
  await sidebar(page, "Quiz");
  await page.getByRole("link", { name: "Importieren" }).click();
  await files(page).setInputFiles({
    name: "fragen.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await expect(page.getByText("15 gültig", { exact: true })).toBeVisible();
  await button(page, "15 Fragen übernehmen").click();
  await toast(page, "15 Fragen übernommen");

  // A visitor finds the quiz where it is hidden.
  await arrives(async () => {
    await site.goto(WEBSITE_URL);
    await site.getByRole("link", { name: "Janne", exact: true }).click();
    await expect(site).toHaveURL(QUIZ);
    await expect(button(site, "Klicke zum Spielen")).toBeVisible({ timeout: 1_000 });
  });
  await isHydrated(site);

  /** Plays from the start to the reveal of the last level; returns the questions it saw. */
  const win = async (t: { hit: string; lock: string; next: string }) => {
    const seen: string[] = [];
    for (const number of questions) {
      await button(site, `Level ${number}`).click();
      seen.push((await site.getByRole("heading", { level: 2 }).textContent())!);
      await site.locator("label").filter({ hasText: t.hit }).first().click();
      await button(site, t.lock).click();
      // Right, or there would be no next level.
      await expect(button(site, t.next)).toBeEnabled();
      await button(site, t.next).click();
    }
    await expect(site.getByRole("heading", { name: "Level 15" })).toBeVisible();
    return seen.toSorted();
  };
  await button(site, "Klicke zum Spielen").click();
  expect(await win({ hit: "Treffer", lock: "Einloggen", next: "Weiter" })).toEqual(
    questions.map((number) => `Frage ${number}`).toSorted(),
  );

  // The same questions in English, over the switch in the footer.
  await site.locator("footer").getByRole("link", { name: "Zu Englisch wechseln" }).click();
  await expect(site).toHaveURL(`${WEBSITE_URL}/en/cause-nobody-asked`);
  await isHydrated(site);
  await button(site, "Click to play").click();
  expect(await win({ hit: "Hit", lock: "Lock in", next: "Next" })).toEqual(
    questions.map((number) => `Question ${number}`).toSorted(),
  );

  // On the phone one question changes, and the next round has it.
  await phone.page.goto(DASHBOARD_URL);
  await phone.module("Quiz");
  await phone.page.getByRole("link", { name: /^Frage 7/ }).tap();
  await textbox(phone.page, "Frage").fill("Geänderte Frage 7");
  await button(phone.page, "Speichern").tap();
  await toast(phone.page, "Gespeichert");
  await arrives(async () => {
    const round = await site.request.get(`${WEBSITE_URL}/quiz/round?lang=de`);
    expect(await round.text()).toContain("Geänderte Frage 7");
  });

  // Without it there are too few for a game.
  await button(phone.page, "Weitere Aktionen").tap();
  await phone.page.getByRole("menuitem", { name: "Löschen" }).tap();
  await button(phone.page.getByRole("dialog", { name: "Frage löschen?" }), "Löschen").tap();
  await expect(phone.page.getByText("14 von 15 Fragen")).toBeVisible();
  await arrives(async () => {
    await site.goto(QUIZ);
    await expect(site.getByText("Hier ist noch nichts.")).toBeVisible({ timeout: 1_000 });
  });

  expect([...visitor.hosts]).toEqual([WEBSITE_URL]);
  expect([...errors, ...visitor.errors, ...phone.errors]).toEqual([]);
  await Promise.all([visitor.close(), phone.close()]);
});

test("from a searched place to a marker on the globe", async ({ page, browser }) => {
  test.setTimeout(300_000);
  const errors = collectBrowserErrors(page);
  // A globe that stands still.
  const visitor = await visit(browser, { reducedMotion: "reduce" });
  const site = visitor.page;
  const phone = await onPhone(browser);

  /** Finds the place, names it in both languages and gives it images with alt texts. */
  const create = async (
    search: string,
    { en, date, tag, alts }: { en: string; date: string; tag: string; alts: [string, string][] },
  ) => {
    await page.getByRole("link", { name: "Landmark anlegen" }).click();
    await page.getByRole("combobox", { name: "Ort suchen" }).fill(search);
    await page.getByRole("listbox", { name: "Ort suchen" }).getByRole("option").click();
    await expect(textbox(page, "Name")).toHaveValue(search);
    await tab(page, "Name", "EN").click();
    await textbox(page, "Name").fill(en);
    await page.getByLabel("Datum").fill(date);
    await page.getByPlaceholder("Tag hinzufügen").fill(`${tag},`);
    await files(page).setInputFiles(
      alts.map((_, index) => ({ name: `${index}.jpg`, mimeType: "image/jpeg", buffer: PHOTO })),
    );
    const thumbs = page
      .getByRole("list", { name: "Bilder" })
      .getByRole("button", { name: /^Bild \d+$/ });
    await expect(thumbs).toHaveCount(alts.length, { timeout: 30_000 });
    await expect(button(page, "Speichern")).toBeEnabled({ timeout: 30_000 });
    for (const [index, [alt, english]] of alts.entries()) {
      const field = `Alt-Text von Bild ${index + 1}`;
      await thumbs.nth(index).click();
      await tab(page, field, "DE").click();
      await textbox(page, field).fill(alt);
      await tab(page, field, "EN").click();
      await textbox(page, field).fill(english);
    }
    await button(page, "Speichern").click();
    await toast(page, `„${search}“ angelegt`);
  };

  await page.goto(DASHBOARD_URL);
  await sidebar(page, "Jannegram");
  await create("Beispielsee", {
    en: "Example lake",
    date: "2026-09-14",
    tag: "see",
    alts: [
      ["Ufer", "Shore"],
      ["Steg", "Pier"],
    ],
  });
  await create("Beispielturm", {
    en: "Example tower",
    date: "2025-06-08",
    tag: "stadt",
    alts: [["Turm", "Tower"]],
  });

  // A visitor sees both on the globe and opens one there.
  const markers = site.locator(".globe-marker");
  const place = site.getByRole("article");
  const isReady = () =>
    expect(site.locator("[data-jannegram]")).toHaveAttribute("data-jannegram", "ready");
  await arrives(async () => {
    await site.goto(WEBSITE_URL);
    await site.locator("header").getByRole("link", { name: "Jannegram" }).click();
    await expect(site.locator("#places a")).toHaveCount(2, { timeout: 1_000 });
  });
  await isReady();
  await onEveryDevice(site, "website-flow-jannegram", "NASA Earth Observatory", {
    settled: isReady,
  });
  await button(site, "Orte").click();
  const lake = site.locator("#places").getByRole("link", { name: /^Beispielsee/ });
  const id = new URL((await lake.getAttribute("href"))!, WEBSITE_URL).searchParams.get("place")!;
  await button(site, "Orte").click();
  // On the whole earth both are close to each other; closer, each has its own marker.
  const closer = button(site, "Näher heran");
  await expect(async () => {
    if ((await markers.count()) < 2) await closer.click({ timeout: 1_000 });
    await expect(markers).toHaveCount(2, { timeout: 500 });
  }).toPass();
  const box = (await site.locator(`.globe-marker[data-places="${id}"]`).boundingBox())!;
  await site.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(site).toHaveURL(`${WEBSITE_URL}/jannegram?place=${id}`);
  await expect(place.getByRole("heading")).toHaveText("Beispielsee");
  await expect(place).toContainText("14.09.2026");
  await expect(place).toContainText("#see");
  const image = place.getByRole("img");
  await expect(image).toHaveAccessibleName("Ufer");
  await button(place, "Nächstes Bild").click();
  await expect(image).toHaveAccessibleName("Steg");
  await expect(image).toHaveJSProperty("complete", true);
  await site.goBack();
  await expect(place).toHaveCount(0);

  // The shared address in English.
  await site.goto(`${WEBSITE_URL}/en/jannegram?place=${id}`);
  await expect(place.getByRole("heading")).toHaveText("Example lake");
  await expect(image).toHaveAccessibleName("Shore");

  // On the phone the lake gets another name and the tower goes.
  await phone.page.goto(DASHBOARD_URL);
  await phone.module("Jannegram");
  await phone.page.getByRole("link", { name: /^Beispielsee/ }).tap();
  await textbox(phone.page, "Name").fill("Am Beispielsee");
  await save(phone.page);
  await phone.module("Jannegram");
  await phone.page.getByRole("link", { name: /^Beispielturm/ }).tap();
  await button(phone.page, "Weitere Aktionen").tap();
  await phone.page.getByRole("menuitem", { name: "Löschen" }).tap();
  await button(
    phone.page.getByRole("dialog", { name: "„Beispielturm“ löschen?" }),
    "Löschen",
  ).tap();
  await expect(phone.page.getByRole("main").getByRole("listitem")).toHaveCount(1);
  await arrives(async () => {
    await site.goto(`${WEBSITE_URL}/jannegram?place=${id}`);
    await expect(site.locator("#places a")).toHaveCount(1, { timeout: 1_000 });
    await expect(place.getByRole("heading")).toHaveText("Am Beispielsee", { timeout: 1_000 });
  });
  await isReady();
  await expect(markers).toHaveCount(1);

  // The search asked only the API, and no page asked anyone else.
  expect([...visitor.hosts].sort()).toEqual([WEBSITE_URL, S3_URL].sort());
  expect([...errors, ...visitor.errors, ...phone.errors]).toEqual([]);
  await Promise.all([visitor.close(), phone.close()]);
});
