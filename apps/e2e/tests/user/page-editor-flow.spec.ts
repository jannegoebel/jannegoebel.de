import { expect, type Locator, type Page, test } from "@playwright/test";
import { addBlock, block, dropBlock, holdBlock, openBlock } from "../../src/blocks.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { PHOTO } from "../../src/dev-image.ts";
import { save, saveStatus } from "../../src/editor.ts";
import { API_URL, DASHBOARD_URL, WEBSITE_URL } from "../../src/environment.ts";
import { give, markdownIn } from "../../src/markdown.ts";

// The page editor the whole way, through the surfaces only: a multiton, a template, a subpage from
// it, its blocks edited and moved, an image in the text, the preview, published, changed, and the
// first version restored, until the website shows it again. The API is asked only to clean up.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };

/** A field's DE/EN tab; the language holds for every field of the page. */
const language = (page: Page, field: string, tab: "DE" | "EN") =>
  page
    .getByRole("tablist", { name: `${field}: Sprache` })
    .first()
    .getByRole("tab", { name: tab });
const textbox = (scope: Page | Locator, name: string) =>
  scope.getByRole("textbox", { name, exact: true });

/** Fills a localized field in both languages and goes back to German. */
async function fillBoth(page: Page, scope: Page | Locator, name: string, de: string, en: string) {
  await language(page, name, "DE").click();
  await textbox(scope, name).fill(de);
  await language(page, name, "EN").click();
  await textbox(scope, name).fill(en);
  await language(page, name, "DE").click();
}

const preview = (page: Page) => page.frameLocator('iframe[title^="Vorschau der Seite auf"]');
const title = (page: Page) => page.getByRole("heading", { level: 1 });
const publish = (page: Page) => page.getByRole("button", { name: "Veröffentlichen" });
const wide = (page: Page) => page.viewportSize()!.width >= 1150;

/** What stands on the page, in its order: headings, paragraphs and images by their alt text. */
const outline = (scope: Page | ReturnType<typeof preview>) =>
  scope
    .locator("main")
    .locator("h2, .jg-prose p, .jg-prose img")
    .evaluateAll((elements) =>
      elements
        .map((element) =>
          element instanceof element.ownerDocument.defaultView!.HTMLImageElement
            ? `[${element.alt}]`
            : // Without the link to itself that a heading ends with.
              (element.textContent ?? "").replace(/#$/, "").trim(),
        )
        .filter(Boolean),
    );

/** Reloads the website until it shows this: publishing clears its cache a moment later. */
async function shows(website: Page, expected: string[]) {
  await expect(async () => {
    await website.reload();
    expect(await outline(website)).toEqual(expected);
  }).toPass({ timeout: 20_000 });
}

test("template, subpage, preview, publish, and back to the first version", async ({ page }) => {
  test.setTimeout(300_000);
  const stamp = Date.now().toString(36);
  let collectionId: string | null = null;
  const visitors = await page.context().browser()!.newContext();
  try {
    // A multiton, in the navigation.
    await page.goto(`${DASHBOARD_URL}/`);
    await page
      .getByRole("complementary")
      .getByRole("button", { name: "Collection anlegen" })
      .click();
    const create = page.getByRole("dialog", { name: "Collection anlegen" });
    await create.getByRole("radio", { name: "Multiton" }).check();
    await fillBoth(page, create, "Label", `Notizen ${stamp}`, `Notes ${stamp}`);
    await create.getByRole("button", { name: "Anlegen" }).click();
    await expect(page.getByText(`„Notizen ${stamp}“ angelegt`)).toBeVisible();
    collectionId = /collections\/([0-9a-f]{24})/.exec(page.url())![1]!;
    await page.getByRole("link", { name: "Einstellungen" }).click();
    await page.getByRole("switch", { name: "In der Navigation sichtbar" }).check();
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert", { exact: true }).first()).toBeVisible();

    // A template: a heading and a text, saved by hand.
    await page.getByRole("tab", { name: "Vorlagen" }).click();
    await page.getByRole("button", { name: "Vorlage anlegen" }).click();
    const named = page.getByRole("dialog", { name: "Vorlage anlegen" });
    await textbox(named, "Name").fill("Notiz");
    await named.getByRole("button", { name: "Vorlage anlegen" }).click();
    await expect(title(page)).toHaveText("Notiz");
    const template = page.url();
    await addBlock(page, "Überschrift");
    await fillBoth(
      page,
      block(page, "Überschrift, Block 1"),
      "Text",
      "Worum geht es?",
      "What is it about?",
    );
    await addBlock(page, "Markdown");
    await fillBoth(page, block(page, "Markdown, Block 2"), "Inhalt", "Kurz gesagt.", "In short.");
    await save(page);
    await onEveryDevice(page, "dashboard-flow-template", "Notiz", {
      settled: async () => {
        await expect(block(page, "Markdown, Block 2")).toBeVisible();
        if (wide(page)) await expect(preview(page).getByText("Kurz gesagt.")).toBeVisible();
      },
    });

    // A subpage from it.
    await page.getByRole("link", { name: "Zurück zu den Vorlagen" }).click();
    await page.getByRole("link", { name: `Zurück zu Notizen ${stamp}` }).click();
    await page.getByRole("button", { name: "Unterseite anlegen" }).first().click();
    const subpage = page.getByRole("dialog", { name: "Unterseite anlegen" });
    await fillBoth(page, subpage, "Titel", "Am See", "At the lake");
    await subpage.getByRole("combobox", { name: "Vorlage" }).click();
    await page.getByRole("option", { name: "Notiz" }).click();
    await subpage.getByRole("button", { name: "Anlegen" }).click();
    await expect(title(page)).toHaveText("Am See");
    await expect(page).toHaveURL(/\/pages\/[0-9a-f]{24}$/);
    const editor = page.url();
    await expect.poll(() => outline(preview(page))).toEqual(["Worum geht es?", "Kurz gesagt."]);

    // Its text, with an image dropped into it, in both languages.
    const text = textbox(await openBlock(page, "Markdown, Block 2"), "Inhalt");
    await text.fill("Ein Tag am Wasser.");
    await give(text, "drop", [{ name: "see.jpg", bytes: PHOTO }]);
    await expect(text).toHaveText(/!\[\]\(upload:[0-9a-f]{24}\)/, { timeout: 20_000 });
    const [image] = /!\[\]\(upload:[0-9a-f]{24}\)/.exec(await markdownIn(text))!;
    await text.fill(`Ein Tag am Wasser.\n\n${image.replace("[]", "[Der See]")}`);
    await language(page, "Inhalt", "EN").click();
    await text.fill(`A day by the water.\n\n${image.replace("[]", "[The lake]")}`);
    await language(page, "Inhalt", "DE").click();

    // The text goes before the heading, by mouse; the preview follows at once.
    await holdBlock(page, "Markdown, Block 2", block(page, "Überschrift, Block 1"), 0.2);
    await dropBlock(page);
    await expect(block(page, "Markdown, Block 1")).toBeVisible();
    const first = ["Ein Tag am Wasser.", "[Der See]", "Worum geht es?"];
    await expect.poll(() => outline(preview(page))).toEqual(first);
    await page.getByRole("tab", { name: "Einstellungen" }).click();
    await fillBoth(page, page, "Teaser", "Ein Tag draußen.", "A day outside.");
    await page.getByRole("tab", { name: "Inhalt" }).click();

    // Nobody saved: it did so itself, and a reload has everything.
    await expect(saveStatus(page)).toHaveText("Gespeichert", { timeout: 15_000 });
    await page.reload();
    await expect.poll(() => outline(preview(page))).toEqual(first);

    // The preview in English and on the phone, with the image.
    const tools = page.getByRole("region", { name: "Vorschau" });
    await tools.getByRole("tab", { name: "EN" }).click();
    await tools.getByRole("tab", { name: "iPhone" }).click();
    await expect(page.getByText("402 × 874")).toBeVisible();
    const firstEnglish = ["A day by the water.", "[The lake]", "What is it about?"];
    await expect.poll(() => outline(preview(page))).toEqual(firstEnglish);
    const loaded = () =>
      expect
        .poll(() =>
          preview(page)
            .locator("main img")
            .first()
            .evaluate((element) => (element as HTMLImageElement).naturalWidth),
        )
        .toBeGreaterThan(0);
    await loaded();
    await tools.getByRole("tab", { name: "DE" }).click();
    await tools.getByRole("tab", { name: "MacBook" }).click();
    await onEveryDevice(page, "dashboard-flow-editor", "Am See", {
      settled: async () => {
        await expect(block(page, "Markdown, Block 1")).toBeVisible();
        if (wide(page)) await loaded();
      },
    });
    await page.goto(`${editor}?tab=preview`);
    await onEveryDevice(page, "dashboard-flow-preview", "Am See", { settled: loaded });

    // Published, visitors see it in both languages.
    await publish(page).click();
    await expect(page.getByText("Am See ist jetzt online.")).toBeVisible();
    const german = await visitors.newPage();
    const address = `${WEBSITE_URL}/notizen-${stamp}/am-see`;
    await german.goto(address);
    await shows(german, first);
    await expect(title(german)).toHaveText("Am See");
    const english = await visitors.newPage();
    await english.goto(`${WEBSITE_URL}/en/notes-${stamp}/at-the-lake`);
    await shows(english, firstEnglish);

    // Changed and published again: the text shorter, without the image, and a new heading.
    await page.goto(editor);
    await textbox(await openBlock(page, "Markdown, Block 1"), "Inhalt").fill("Es hat geregnet.");
    await textbox(await openBlock(page, "Überschrift, Block 2"), "Text").fill("Und dann?");
    await publish(page).click();
    await expect(page.getByText("Am See ist jetzt online.")).toBeVisible();
    const second = ["Es hat geregnet.", "Und dann?"];
    await shows(german, second);

    // The first version, looked at and restored; the website waits for publishing.
    await page.getByRole("button", { name: "Versionen", exact: true }).click();
    const versions = page.getByRole("list", { name: "Versionen" }).getByRole("button");
    await expect(versions).toHaveCount(3);
    await versions.nth(2).click();
    await expect.poll(() => outline(preview(page))).toEqual(first);
    await onEveryDevice(page, "dashboard-flow-version", "Am See", { settled: loaded });
    await page.getByRole("button", { name: "Als Entwurf wiederherstellen" }).click();
    await page
      .getByRole("dialog", { name: "Version wiederherstellen?" })
      .getByRole("button", { name: "Als Entwurf wiederherstellen" })
      .click();
    await expect(page.getByText(/^Version vom .* wiederhergestellt$/)).toBeVisible();
    await expect.poll(() => outline(preview(page))).toEqual(first);
    await german.reload();
    expect(await outline(german)).toEqual(second);

    // Published, it is there again, at the same address.
    await publish(page).click();
    await expect(page.getByText("Am See ist jetzt online.")).toBeVisible();
    await shows(german, first);
    await expect(german).toHaveURL(address);
    await shows(english, firstEnglish);

    // None of it touched the template.
    await page.goto(template);
    await expect.poll(() => outline(preview(page))).toEqual(["Worum geht es?", "Kurz gesagt."]);
  } finally {
    await visitors.close();
    if (collectionId) {
      const pages = await page.request.get(`${API}/collections/${collectionId}/pages`);
      for (const { id } of pages.ok() ? (await pages.json()).data : []) {
        await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
      }
      await page.request.delete(`${API}/collections/${collectionId}`, { headers: HEADERS });
    }
  }
});
