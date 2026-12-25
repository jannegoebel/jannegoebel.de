import { expect, type Page, test } from "@playwright/test";
import { PHOTO } from "../../src/dev-image.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";

// The block forms of a page: each of the nine types, moving, duplicating, deleting with undo,
// images in Markdown, and missing translations inside blocks, down to a column's block and a
// gallery's image. A collection of its own, deleted at the end.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const UPLOAD_IN_TEXT = /!\[\]\(upload:[0-9a-f]{24}\)/;

async function api(page: Page, method: "post" | "put", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}`).toBe(true);
  return (await response.json()).data;
}

const photo = (name: string) => ({ name, mimeType: "image/jpeg", buffer: PHOTO });
const block = (page: Page, name: string) => page.getByRole("group", { name, exact: true });
const textbox = (scope: Page | ReturnType<Page["locator"]>, name: string) =>
  scope.getByRole("textbox", { name, exact: true });
const languageTab = (page: Page, name: string, language: "DE" | "EN") =>
  page
    .getByRole("tablist", { name: `${name}: Sprache` })
    .first()
    .getByRole("tab", { name: language });

async function addBlock(page: Page, type: string) {
  await page.getByRole("button", { name: "Block", exact: true }).click();
  const menu = page.getByRole("menu", { name: "Block", exact: true });
  await menu.getByRole("menuitem", { name: type, exact: true }).click();
  // Closed for good: while it fades out, its items would answer for the next menu's too.
  await expect(menu).toBeHidden();
}

test("blocks: the nine forms, moving and deleting, missing translations inside blocks", async ({
  page,
}) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const collection = await api(page, "post", "/collections", {
    type: "multiton",
    label: { de: `Blocks ${stamp}`, en: `Blocks ${stamp}` },
    slug: { de: `blocks-${stamp}`, en: `blocks-${stamp}` },
  });
  try {
    await api(page, "put", `/collections/${collection.id}/properties`, {
      properties: [
        {
          id: "status",
          name: { de: "Status", en: "Status" },
          type: "select",
          translatable: false,
          options: [{ id: "live", label: { de: "live", en: "live" }, color: "green" }],
        },
      ],
    });
    const subpage = await api(page, "post", `/collections/${collection.id}/pages`, {
      title: { de: "Personal v2", en: "Personal v2" },
    });
    const editor = `${DASHBOARD_URL}/collections/${collection.id}/pages/${subpage.id}`;
    await page.goto(editor);
    await expect(page.getByText("Noch keine Blocks")).toBeVisible();

    // Markdown in German with an image at the cursor: English is missing.
    await addBlock(page, "Markdown");
    const markdown = block(page, "Markdown, Block 1");
    await expect(markdown).toBeFocused();
    await textbox(markdown, "Inhalt").fill("Personal v2 ist die zweite Version meiner Website.");
    await markdown.locator('input[type="file"]').setInputFiles(photo("architektur.jpg"));
    await expect(textbox(markdown, "Inhalt")).toHaveValue(UPLOAD_IN_TEXT);
    await expect(textbox(markdown, "Inhalt")).toHaveValue(
      /^Personal v2 ist die zweite Version meiner Website\.\n\n!\[\]\(upload:/,
    );
    await expect(markdown.getByText("Platzhalter an der Cursor-Position")).toBeHidden({
      timeout: 20_000,
    });
    const warning = page.getByRole("alert").filter({ hasText: "Englische Fassung unvollständig" });
    await expect(warning).toContainText("1 Feld fehlt: Block 1.");

    // A heading in both languages, as H3, with its anchor.
    await addBlock(page, "Überschrift");
    const heading = block(page, "Überschrift, Block 2");
    await textbox(heading, "Text").fill("Architektur");
    await expect(heading).toContainText("Anker: #architektur");
    await heading.getByRole("button", { name: "H3" }).click();
    await expect(heading.getByRole("button", { name: "H3" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await languageTab(page, "Text", "EN").click();
    await textbox(heading, "Text").fill("Architecture");
    await expect(heading).toContainText("Anker: #architecture");
    await languageTab(page, "Text", "DE").click();

    // Columns: a link button in the first, German only.
    await addBlock(page, "Spalten");
    const columns = block(page, "Spalten, Block 3");
    await columns.getByRole("button", { name: "Block in Spalte 1" }).click();
    await page
      .getByRole("menu", { name: "Block in Spalte 1" })
      .getByRole("menuitem", { name: "Link-Button" })
      .click();
    await textbox(columns, "Label").fill("Zur Live-Version");
    await textbox(columns, "URL").fill("https://jannegoebel.de");
    await columns.getByRole("button", { name: "Block in Spalte 2" }).click();
    // No columns in columns.
    const inColumn = page.getByRole("menu", { name: "Block in Spalte 2" });
    await expect(inColumn.getByRole("menuitem", { name: "Markdown" })).toBeVisible();
    await expect(inColumn.getByRole("menuitem", { name: "Spalten" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(inColumn).toBeHidden();

    // A gallery of two images; the second gets its texts, the first none.
    await addBlock(page, "Galerie");
    const gallery = block(page, "Galerie, Block 4");
    await gallery
      .locator('input[type="file"]')
      .setInputFiles([photo("huette.jpg"), photo("wald.jpg")]);
    await expect(gallery.getByRole("button", { name: /^Bild [12]$/ })).toHaveCount(2, {
      timeout: 20_000,
    });
    await gallery.getByRole("button", { name: "Bild 2", exact: true }).click();
    await textbox(gallery, "Alt-Text von Bild 2").fill("Hütte am Waldrand");
    await languageTab(page, "Alt-Text von Bild 2", "EN").click();
    await textbox(gallery, "Alt-Text von Bild 2").fill("Hut at the edge of the forest");
    await languageTab(page, "Alt-Text von Bild 2", "DE").click();

    // A table: arrows move through the cells.
    await addBlock(page, "Tabelle");
    const table = block(page, "Tabelle, Block 5");
    await textbox(table, "Kopf, Spalte 1").fill("Bereich");
    await page.keyboard.press("ArrowRight");
    await expect(textbox(table, "Kopf, Spalte 2")).toBeFocused();
    await page.keyboard.type("Technik");
    await page.keyboard.press("ArrowDown");
    await expect(textbox(table, "Zeile 1, Spalte 2")).toBeFocused();
    await expect(table).toContainText("Englische Fassung fehlt in 2 Zellen");
    await languageTab(page, "Zellen", "EN").click();
    await textbox(table, "Kopf, Spalte 1").fill("Area");
    await textbox(table, "Kopf, Spalte 2").fill("Technology");
    await expect(table).not.toContainText("Fassung fehlt");
    await languageTab(page, "Zellen", "DE").click();
    // A column added and removed again; a removed row comes back with its texts.
    await table.getByRole("button", { name: "Spalte", exact: true }).click();
    await expect(textbox(table, "Kopf, Spalte 3")).toBeVisible();
    await table.getByRole("button", { name: "Spalte 3 entfernen" }).click();
    await expect(textbox(table, "Kopf, Spalte 3")).toHaveCount(0);
    await textbox(table, "Zeile 1, Spalte 1").fill("API");
    await table.getByRole("button", { name: "Zeile 1 entfernen" }).click();
    await expect(textbox(table, "Zeile 1, Spalte 1")).toHaveCount(0);
    await expect(table.getByRole("button", { name: "Kopfzeile entfernen" })).toBeDisabled();
    await page
      .getByRole("listitem")
      .filter({ hasText: "Zeile entfernt" })
      .getByRole("button", { name: "Rückgängig" })
      .click();
    await expect(textbox(table, "Zeile 1, Spalte 1")).toHaveValue("API");
    await textbox(table, "Zeile 1, Spalte 1").fill("");

    // Image, property and divider.
    await addBlock(page, "Bild");
    const image = block(page, "Bild, Block 6");
    await image.locator('input[type="file"]').setInputFiles(photo("feldberg.jpg"));
    await expect(image.getByText("1600 × 900")).toBeVisible({ timeout: 20_000 });
    await image.getByRole("button", { name: "Breit" }).click();
    await textbox(image, "Alt-Text").fill("Blick über den Feldberg");
    await languageTab(page, "Alt-Text", "EN").click();
    await textbox(image, "Alt-Text").fill("View over the Feldberg");
    await languageTab(page, "Alt-Text", "DE").click();
    await addBlock(page, "Eigenschaft");
    await expect(block(page, "Eigenschaft, Block 7").getByRole("combobox")).toHaveText(/Status/);
    await addBlock(page, "Trenner/Abstand");
    const divider = block(page, "Trenner/Abstand, Block 8");
    await expect(divider.getByRole("button", { name: "L", exact: true })).toBeDisabled();
    await divider.getByRole("radio", { name: "Abstand" }).check();
    await divider.getByRole("button", { name: "L", exact: true }).click();

    // Duplicate, move, delete and bring back.
    await divider.getByRole("button", { name: "Duplizieren: Trenner/Abstand, Block 8" }).click();
    await expect(block(page, "Trenner/Abstand, Block 9")).toBeFocused();
    await block(page, "Trenner/Abstand, Block 9")
      .getByRole("button", { name: "Löschen: Trenner/Abstand, Block 9" })
      .click();
    await expect(block(page, "Trenner/Abstand, Block 9")).toHaveCount(0);
    await table.getByRole("button", { name: "Löschen: Tabelle, Block 5" }).click();
    await expect(page.getByRole("group", { name: /^Tabelle/ })).toHaveCount(0);
    await page
      .getByRole("listitem")
      .filter({ hasText: "Tabelle gelöscht" })
      .getByRole("button", { name: "Rückgängig" })
      .click();
    await expect(textbox(block(page, "Tabelle, Block 5"), "Kopf, Spalte 1")).toHaveValue("Bereich");
    await heading.getByRole("button", { name: "Nach oben: Überschrift, Block 2" }).click();
    await expect(block(page, "Überschrift, Block 1")).toBeVisible();
    await expect(block(page, "Markdown, Block 2")).toBeVisible();
    await expect(
      block(page, "Überschrift, Block 1").getByRole("button", {
        name: "Nach oben: Überschrift, Block 1",
      }),
    ).toBeDisabled();

    // Saved; publishing names what is missing inside the blocks.
    await page.getByRole("button", { name: "Speichern" }).first().click();
    await expect(page.locator('[data-slot="save-status"]')).toHaveText("Gespeichert");
    await expect(warning).toContainText("2 Felder fehlen: Block 2, Block 3.");
    await onEveryDevice(page, "dashboard-page-blocks", "Block 1 von 8");
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    const incomplete = page.getByRole("dialog", { name: "Noch nicht vollständig" });
    await expect(incomplete).toContainText("Block 2 · Markdown (EN)");
    await expect(incomplete).toContainText("Block 2 · Markdown (DE, Bild ohne Alt-Text)");
    await expect(incomplete).toContainText("Block 3 · Spalten · Spalte 1 · Link-Button (EN)");
    await expect(incomplete).toContainText("Block 4 · Galerie · Bild 1 (DE, leer)");

    // "Go to field" opens the column's block and the gallery's image.
    await incomplete
      .getByRole("button", { name: "Zum Feld: Block 3 · Spalten · Spalte 1 · Link-Button (EN)" })
      .click();
    await expect(textbox(columns, "Label")).toBeFocused();
    await expect(languageTab(page, "Label", "EN")).toHaveAttribute("aria-selected", "true");
    await page.keyboard.type("To the live version");
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    await incomplete
      .getByRole("button", { name: "Zum Feld: Block 4 · Galerie · Bild 1 (DE, leer)" })
      .click();
    await expect(textbox(gallery, "Alt-Text von Bild 1")).toBeFocused();
    await page.keyboard.type("Waldweg");
    await languageTab(page, "Alt-Text von Bild 1", "EN").click();
    await textbox(gallery, "Alt-Text von Bild 1").fill("Forest path");

    // The image in Markdown gets its alt text; English gets its text.
    const markdownNow = block(page, "Markdown, Block 2");
    await languageTab(page, "Inhalt", "DE").click();
    await expect(markdownNow).toContainText("Ein Bild hat keinen Alt-Text");
    const source = await textbox(markdownNow, "Inhalt").inputValue();
    await textbox(markdownNow, "Inhalt").fill(source.replace("![]", "![Architektur]"));
    await expect(markdownNow).not.toContainText("Ein Bild hat keinen Alt-Text");
    await languageTab(page, "Inhalt", "EN").click();
    await textbox(markdownNow, "Inhalt").fill("Personal v2 is the second version of my website.");
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    await expect(page.getByText("Personal v2 ist jetzt online.")).toBeVisible();

    // Stored as shown.
    await page.reload();
    await expect(page.getByRole("group", { name: /, Block \d$/ })).toHaveCount(8);
    const stored = (await (await page.request.get(`${API}/pages/${subpage.id}`)).json()).data;
    expect(stored.published.blocks.map((each: { type: string }) => each.type)).toEqual([
      "heading",
      "markdown",
      "columns",
      "gallery",
      "table",
      "image",
      "property",
      "divider",
    ]);
    expect(stored.published.blocks[0]).toMatchObject({ level: 3, text: { en: "Architecture" } });
    expect(stored.published.blocks[1].source.de).toMatch(/!\[Architektur\]\(upload:[0-9a-f]{24}\)/);
    expect(stored.published.blocks[7]).toMatchObject({ kind: "space", size: "l" });

    // The collection's description takes images the same way.
    await page.goto(`${DASHBOARD_URL}/collections/${collection.id}/settings`);
    const description = textbox(page, "Beschreibung");
    await description.fill("Was ich baue.");
    await page.locator('input[type="file"]').last().setInputFiles(photo("cover.jpg"));
    await expect(description).toHaveValue(UPLOAD_IN_TEXT);
    await expect(page.getByText("Platzhalter an der Cursor-Position")).toBeHidden({
      timeout: 20_000,
    });
    await languageTab(page, "Beschreibung", "EN").click();
    await description.fill("What I build.");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Ein Bild im Text hat keinen Alt-Text.")).toBeVisible();
    await languageTab(page, "Beschreibung", "DE").click();
    await description.fill((await description.inputValue()).replace("![]", "![Werkstatt]"));
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert").first()).toBeVisible();
  } finally {
    const pages = await page.request.get(`${API}/collections/${collection.id}/pages`);
    for (const { id } of pages.ok() ? (await pages.json()).data : []) {
      await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
    }
    await page.request.delete(`${API}/collections/${collection.id}`, { headers: HEADERS });
  }
});
