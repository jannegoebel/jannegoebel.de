import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { WEBSITE_URL } from "../../src/environment.ts";
import { emptyQuiz, internalApi } from "../../src/internal-api.ts";
import { expectNoHorizontalOverflow } from "../../src/overflow.ts";
import { saveScreenshot } from "../../src/screenshot.ts";

// The quiz show with questions of the dashboard. In the user project, alone: other tests expect the
// quiz to be empty. The rules themselves are tested in packages/content; here they are played.

const QUIZ = `${WEBSITE_URL}/wer-hat-gefragt`;
const both = (de: string, en = de) => ({ de, en });

/** Adds `count` questions; the right answer is always a "Treffer", the others are "Niete". */
async function addQuestions(page: Page, count: number, { kind = "normal", from = 1 } = {}) {
  for (let number = from; number < from + count; number++) {
    await internalApi(page, "post", "/quiz/questions", {
      kind,
      correct: kind === "normal" ? "c" : "all",
      question: both(
        number % 3 === 0
          ? `Frage ${number}, die so lang ist, dass sie auf dem iPhone über mehrere Zeilen läuft und auf dem MacBook in eine passt?`
          : `Frage ${number}`,
        `Question ${number}`,
      ),
      answers: [
        "Niete 1",
        "Niete 2, mit etwas mehr Text für zwei Zeilen",
        "Treffer",
        "Niete 3",
      ].map((text) => both(text, text.replace("Niete", "Miss").replace("Treffer", "Hit"))),
    });
  }
}

const level = (page: Page, number: number) =>
  page.getByRole("button", { name: `Level ${number}`, exact: true });
const end = (page: Page, number: number) =>
  page.getByRole("heading", { name: `Level ${number}`, exact: true });
const answer = (page: Page, name: string | RegExp) => page.getByRole("radio", { name });
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

async function start(page: Page) {
  await page.goto(QUIZ);
  await expect(page.locator("astro-island")).not.toHaveAttribute("ssr");
  await button(page, "Klicke zum Spielen").click();
  await level(page, 1).click();
}

/** Answers the open question with the mouse, up to the reveal. */
async function lockIn(page: Page, name: string) {
  await page.locator("label").filter({ hasText: name }).first().click();
  await button(page, "Einloggen").click();
  await expect(button(page, "Weiter")).toBeEnabled();
}

/** Plays from the open question of `from` on until the one of `to` is open. */
async function reach(page: Page, from: number, to: number) {
  for (let number = from; number < to; number++) {
    await lockIn(page, "Treffer");
    await button(page, "Weiter").click();
    await level(page, number + 1).click();
  }
}

// The suspense takes half a second then instead of 2.5.
test.use({ contextOptions: { reducedMotion: "reduce" } });
test.afterEach(({ page }) => emptyQuiz(page));

test("too few questions are no game, and search engines stay out", async ({ page }) => {
  await addQuestions(page, 14);
  await expect(async () => {
    await page.goto(WEBSITE_URL);
    await page.getByRole("link", { name: "Janne", exact: true }).click();
    await expect(page).toHaveURL(QUIZ);
    await expect(page).toHaveTitle("Wer hat gefragt? · janne göbel");
    await expect(page.getByText("Hier ist noch nichts.")).toBeVisible();
  }).toPass();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
  const sitemap = await (await page.request.get(`${WEBSITE_URL}/sitemap.xml`)).text();
  expect(sitemap).toContain("/kontakt");
  expect(sitemap).not.toContain("wer-hat-gefragt");
  const round = await page.request.get(`${WEBSITE_URL}/quiz/round?lang=de`);
  expect(round.headers()["cache-control"]).toBe("no-store");
  expect((await round.json()).data).toEqual({ round: null });

  // With the fifteenth it is one, as soon as the website heard of it.
  await addQuestions(page, 1, { from: 15 });
  await expect(async () => {
    await page.goto(QUIZ);
    await expect(button(page, "Klicke zum Spielen")).toBeVisible({ timeout: 1000 });
  }).toPass();
});

test.describe("with enough questions", () => {
  test.beforeEach(async ({ page }) => {
    test.setTimeout(240_000);
    await addQuestions(page, 15);
    await expect(async () => {
      const response = await page.request.get(`${WEBSITE_URL}/quiz/round?lang=de`);
      expect((await response.json()).data.round).toHaveLength(15);
    }).toPass();
  });

  test("a whole round with the keyboard alone, and another one", async ({ page }) => {
    const errors = collectBrowserErrors(page);
    await page.goto(QUIZ);
    await expect(page.locator("astro-island")).not.toHaveAttribute("ssr");
    await onEveryDevice(page, "website-quiz-start", "Wer hat gefragt?");
    await expect(page.locator("astro-island")).not.toHaveAttribute("ssr");
    const play = button(page, "Klicke zum Spielen");
    while (!(await play.evaluate((element) => element === document.activeElement)))
      await page.keyboard.press("Tab");
    await saveScreenshot(page, "website-quiz-start-focused");
    await page.keyboard.press("Enter");

    const keys = ["a", "2", "C", "4"];
    const seen = new Set<string>();
    for (let number = 1; number <= 15; number++) {
      await expect(level(page, number)).toBeFocused();
      if (number === 1) await saveScreenshot(page, "website-quiz-level");
      // The first box goes by itself.
      if (number > 1) await page.keyboard.press("Enter");
      const question = page.getByRole("heading", { level: 2, name: /^Frage/ });
      await expect(question).toBeFocused();
      seen.add((await question.textContent())!);
      const texts = await page.locator("label").allTextContents();
      const right = texts.findIndex((text) => text.includes("Treffer"));
      // Changed as often as one likes, until it is locked in.
      await page.keyboard.press(keys[(right + 1) % 4]!);
      await expect(page.getByRole("radio").nth((right + 1) % 4)).toBeChecked();
      await page.keyboard.press(keys[right]!);
      await expect(answer(page, /Treffer/)).toBeChecked();
      await expect(answer(page, /Treffer/)).toBeFocused();
      if (number === 7)
        await onEveryDevice(page, "website-quiz-question", "Aufhören", { reload: false });
      await page.keyboard.press("Enter");
      await expect(button(page, "Weiter")).toBeFocused();
      await expect(page.locator("form [aria-live]")).toHaveText("Richtig");
      await expect(answer(page, /Treffer Richtig/)).toBeDisabled();
      if (number === 7)
        await onEveryDevice(page, "website-quiz-right", "Weiter", { reload: false });
      await page.keyboard.press("Enter");
    }
    expect(seen.size).toBe(15);
    await expect(end(page, 15)).toBeFocused();
    await onEveryDevice(page, "website-quiz-won", "Neustarten", { reload: false });
    await page.keyboard.press("Tab");
    await expect(button(page, "Neustarten")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(level(page, 1)).toBeFocused();
    expect(errors).toEqual([]);
  });

  test("a wrong answer loses, down to the last safe level", async ({ page }) => {
    await start(page);
    await lockIn(page, "Niete 1");
    await expect(page.locator("form [aria-live]")).toHaveText(/^Falsch\. Richtig: [A-D], Treffer$/);
    await expect(answer(page, /Niete 1 Falsch/)).toBeChecked();
    await expect(answer(page, /Treffer Richtig/)).not.toBeChecked();
    await onEveryDevice(page, "website-quiz-wrong", "Weiter", { reload: false });
    await button(page, "Weiter").click();
    await expect(end(page, 0)).toBeVisible();
    await onEveryDevice(page, "website-quiz-lost", "Nochmal versuchen", { reload: false });

    await button(page, "Nochmal versuchen").click();
    await level(page, 1).click();
    await reach(page, 1, 6);
    await lockIn(page, "Niete 3");
    await button(page, "Weiter").click();
    await expect(end(page, 5)).toBeVisible();
  });

  test("quitting asks first and keeps the level", async ({ page }) => {
    await start(page);
    await reach(page, 1, 3);
    await button(page, "Aufhören").click();
    const dialog = page.getByRole("alertdialog", { name: "Aufhören?" });
    await expect(dialog.getByRole("button", { name: "Weiterspielen" })).toBeFocused();
    await onEveryDevice(page, "website-quiz-quit", "Aufhören?", { reload: false });
    // Behind the question the keys of the answers are off.
    await page.keyboard.press("a");
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(button(page, "Aufhören")).toBeFocused();
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);
    await button(page, "Aufhören").click();
    await page.mouse.click(5, 5);
    await expect(dialog).toBeHidden();
    await button(page, "Aufhören").click();
    await dialog.getByRole("button", { name: "Weiterspielen" }).click();
    await expect(dialog).toBeHidden();

    // Once locked in, there is no way out.
    await page.locator("label").filter({ hasText: "Treffer" }).click();
    await button(page, "Einloggen").click();
    await expect(button(page, "Aufhören")).toBeDisabled();
    await button(page, "Weiter").click();
    await level(page, 4).click();
    await button(page, "Aufhören").click();
    await dialog.getByRole("button", { name: "Aufhören" }).click();
    await expect(end(page, 3)).toBeVisible();
    await expect(button(page, "Nochmal versuchen")).toBeVisible();
  });

  test("every joker once, and its result only for this question", async ({ page }) => {
    await start(page);
    const news = page.locator("form [aria-live]");
    const jokers = page.getByRole("group", { name: "Joker" });

    await button(page, "Publikum").click();
    await expect(news).toHaveText(/^Publikum: A \d+ %, B \d+ %, C \d+ %, D \d+ %$/);
    const shares = (await page.locator("label").allTextContents()).map((text) =>
      Number(/(\d+) %/.exec(text)![1]),
    );
    expect(shares.reduce((sum, share) => sum + share, 0)).toBe(100);
    await button(page, "Telefon").click();
    await expect(news).toHaveText(/^Telefon: [A-D]$/);
    await button(page, "Experte").click();
    await expect(news).toHaveText(/^Experte: [A-D]$/);
    // Both answer at their own button, the answers only carry the numbers of the audience. As it
    // is painted, because the website writes in lower case.
    for (const name of ["Telefon", "Experte"]) {
      await expect(jokers.getByRole("button", { name: new RegExp(`^${name}: [A-D]$`) })).toHaveText(
        /^[A-D]$/,
        { useInnerText: true },
      );
    }
    await page.locator("label").filter({ hasText: "Niete 1" }).click();
    await button(page, "50:50").click();
    await expect(news).toHaveText(/^50:50: [A-D], [A-D]$/);
    await expect(page.getByRole("radio", { disabled: true })).toHaveCount(2);
    await expect(answer(page, /Treffer/)).toBeEnabled();
    await onEveryDevice(page, "website-quiz-jokers", "Aufhören", { reload: false });

    // Used up: a second click does nothing, not even in the next question.
    await expect(jokers.getByRole("button", { disabled: true })).toHaveCount(4);
    await reach(page, 1, 2);
    await expect(page.getByRole("radio", { disabled: true })).toHaveCount(0);
    await expect(page.locator("label", { hasText: "%" })).toHaveCount(0);
    await expect(jokers.getByRole("button", { disabled: true })).toHaveCount(4);
    await expect(button(page, "Telefon")).toHaveText("");
    await button(page, "Experte").click({ force: true });
    await expect(news).toBeEmpty();
  });

  test("the levels open over the question on small screens", async ({ page }) => {
    await page.setViewportSize({ width: 402, height: 874 });
    await start(page);
    const toggle = level(page, 1);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    const levels = page.getByRole("listitem").filter({ hasText: "Level" });
    await expect(levels).toHaveCount(15);
    await expect(levels.nth(4)).toHaveText(/5, sicher$/);
    await expect(levels.nth(0)).toHaveAttribute("aria-current", "step");
    await expect(page.getByRole("radio")).toHaveCount(0);
    await saveScreenshot(page, "website-quiz-levels-iphone-light");
    await page.keyboard.press("a");
    await page.keyboard.press("Escape");
    await expect(toggle).toBeFocused();
    await expect(levels).toHaveCount(0);
    await expect(page.getByRole("radio", { checked: true })).toHaveCount(0);

    // On its side the phone has no room for all of them: each can be scrolled to, and nothing
    // covers it.
    await page.setViewportSize({ width: 874, height: 402 });
    await toggle.click();
    await expect(page.locator("form")).toBeHidden();
    await expect(page.getByText("Treffer")).toBeHidden();
    await saveScreenshot(page, "website-quiz-levels-landscape");
    for (const row of await levels.all()) {
      const isOnTop = await row.evaluate((element) => {
        element.scrollIntoView({ block: "nearest", behavior: "instant" });
        const { x, y, height } = element.getBoundingClientRect();
        return document.elementFromPoint(x + 20, y + height / 2) === element;
      });
      expect(isOnTop, (await row.textContent())!).toBe(true);
    }

    // From lg the list covers nothing, so the keys of the answers work, however it was left.
    await page.setViewportSize({ width: 1180, height: 820 });
    await expect(toggle).toBeHidden();
    // The layout is there a frame before the page hears of it.
    const closed = page.locator('[aria-controls="levels"][aria-expanded="false"]');
    await expect(closed).toBeAttached();
    await page.keyboard.press("a");
    await expect(page.getByRole("radio").first()).toBeChecked();
  });

  test("without enough questions for another round the end says so", async ({ page }) => {
    await start(page);
    await lockIn(page, "Niete 1");
    await button(page, "Weiter").click();
    await page.route(
      ({ pathname }) => pathname === "/quiz/round",
      (route) => route.fulfill({ json: { ok: true, message: "ok", data: { round: null } } }),
    );
    await button(page, "Nochmal versuchen").press("Enter");
    // The button is gone, so the text has the focus.
    await expect(page.getByText("Hier ist noch nichts.")).toBeFocused();
  });

  test("another round without a connection says so, and then goes on", async ({
    page,
    context,
  }) => {
    await start(page);
    await lockIn(page, "Niete 1");
    await button(page, "Weiter").click();
    await context.setOffline(true);
    await button(page, "Nochmal versuchen").click();
    await expect(page.getByRole("heading", { name: "Gerade nicht erreichbar" })).toBeFocused();
    await onEveryDevice(page, "website-quiz-offline", "Neu laden", { reload: false });
    await button(page, "Neu laden").click();
    await expect(button(page, "Neu laden")).toBeEnabled();
    await context.setOffline(false);
    await button(page, "Neu laden").click();
    await expect(level(page, 1)).toBeVisible();
  });

  test("without hover a button shows the logo first", async ({ browser }) => {
    const context = await browser.newContext({
      viewport: { width: 402, height: 874 },
      deviceScaleFactor: 3,
      isMobile: true,
      hasTouch: true,
    });
    const page = await context.newPage();
    await page.goto(QUIZ);
    await expect(page.locator("astro-island")).not.toHaveAttribute("ssr");
    await expectNoHorizontalOverflow(page);
    await saveScreenshot(page, "website-quiz-touch");
    await button(page, "Klicke zum Spielen").tap();
    await expect(page.locator("[data-uncovered]")).toBeVisible();
    await page.waitForTimeout(500);
    await saveScreenshot(page, "website-quiz-touch-uncovered");
    await expect(level(page, 1)).toBeVisible();
    await context.close();
  });

  test("without JavaScript there is only the logo", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto(QUIZ);
    await expect(page.getByRole("button", { name: "Klicke zum Spielen" })).toBeHidden();
    await expect(page.locator("main img:visible")).toHaveCount(1);
    await context.close();
  });

  test("in English", async ({ page }) => {
    await page.goto(`${WEBSITE_URL}/en/cause-nobody-asked`);
    await expect(page.locator("astro-island")).not.toHaveAttribute("ssr");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Cause nobody asked");
    await button(page, "Click to play").click();
    await level(page, 1).click();
    await expect(page.getByRole("heading", { level: 2, name: /^Question/ })).toBeVisible();
    await page.locator("label").filter({ hasText: "Hit" }).click();
    await saveScreenshot(page, "website-quiz-question-en");
    await button(page, "Lock in").click();
    await expect(button(page, "Next")).toBeEnabled();
  });
});

test("where every answer is right, all four turn green", async ({ page }) => {
  await addQuestions(page, 15, { kind: "obligatory" });
  // The website may still have the questions of the test before.
  await expect(async () => {
    const response = await page.request.get(`${WEBSITE_URL}/quiz/round?lang=de`);
    const { round } = (await response.json()).data;
    expect(round).toHaveLength(15);
    expect(round[0].answers.every(({ right }: { right: boolean }) => right)).toBe(true);
  }).toPass();
  await start(page);
  await lockIn(page, "Niete 1");
  await expect(answer(page, /Richtig/)).toHaveCount(4);
  await expect(page.locator("form [aria-live]")).toHaveText("Richtig");
});
