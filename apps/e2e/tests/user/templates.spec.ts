import { expect, type Locator, type Page, test } from "@playwright/test";
import { addBlock, block, blockAction, openBlock } from "../../src/blocks.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { save, saveStatus } from "../../src/editor.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";

// Templates: from a subpage or empty, changed in an editor of their own, and copied into new
// subpages. In the user project like the others with collections.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (text: string) => ({ de: text, en: text });

async function api(page: Page, method: "post" | "put", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

const BLOCKS = [
  { id: "first", type: "heading", text: both("Architektur"), level: 2 },
  { id: "second", type: "markdown", source: both("Worum geht es?") },
  { id: "third", type: "property", property: "status" },
];

/** Runs with a multiton that has one property, `status`; deletes everything at the end. */
async function withCollection(
  page: Page,
  run: (collection: { id: string; settings: string }) => Promise<void>,
) {
  const stamp = Date.now().toString(36);
  const { id } = await api(page, "post", "/collections", {
    type: "multiton",
    label: both(`Muster ${stamp}`),
    slug: both(`muster-${stamp}`),
  });
  try {
    await api(page, "put", `/collections/${id}/properties`, {
      properties: [
        {
          id: "status",
          name: { de: "Zustand", en: "State" },
          type: "select",
          translatable: false,
          options: [{ id: "live", label: both("live"), color: "green" }],
        },
      ],
    });
    await run({ id, settings: `${DASHBOARD_URL}/collections/${id}/settings?tab=templates` });
  } finally {
    await page.context().setOffline(false);
    const pages = await page.request.get(`${API}/collections/${id}/pages`);
    for (const each of pages.ok() ? (await pages.json()).data : []) {
      await page.request.delete(`${API}/pages/${each.id}`, { headers: HEADERS });
    }
    await page.request.delete(`${API}/collections/${id}`, { headers: HEADERS });
  }
}

const preview = (page: Page) => page.frameLocator('iframe[title^="Vorschau der Seite auf"]');
const list = (page: Page) => page.getByRole("list", { name: "Vorlagen" });
const nameField = (dialog: Locator) => dialog.getByRole("textbox", { name: "Name" });
const saveButton = (page: Page) => page.getByRole("button", { name: "Speichern", exact: true });
const title = (page: Page) => page.getByRole("heading", { level: 1 });

async function more(page: Page, action: string, button = "Weitere Aktionen") {
  await page.getByRole("button", { name: button, exact: true }).click();
  await page.getByRole("menuitem", { name: action, exact: true }).click();
}

test("a template from a subpage, changed, and a new subpage from it", async ({ page }) => {
  test.setTimeout(120_000);
  await withCollection(page, async ({ id, settings }) => {
    const subpage = await api(page, "post", `/collections/${id}/pages`, { title: both("Projekt") });
    await api(page, "put", `/pages/${subpage.id}/draft`, {
      revision: subpage.revision,
      content: { ...subpage.draft, blocks: BLOCKS },
    });
    const editor = `${DASHBOARD_URL}/collections/${id}/pages/${subpage.id}`;

    // With what is on the screen, saved or not; the name starts with the title.
    await page.goto(editor);
    const heading = await openBlock(page, "Überschrift, Block 1");
    await heading.getByRole("textbox", { name: "Text" }).fill("Aufbau");
    await more(page, "Als Vorlage speichern");
    const dialog = page.getByRole("dialog", { name: "Als Vorlage speichern" });
    await expect(dialog).toContainText("Kopiert die 3 Blocks dieser Seite.");
    await expect(nameField(dialog)).toHaveValue("Projekt");
    await expect(nameField(dialog)).toBeFocused();
    await onEveryDevice(page, "dashboard-template-save-as", "Als Vorlage speichern", {
      reload: false,
      settled: () => expect(dialog).toHaveCSS("opacity", "1"),
    });
    await nameField(dialog).fill("Projekt mit Aufbau");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    const toast = page.getByRole("listitem").filter({ hasText: "Vorlage gespeichert" });
    await toast.getByRole("button", { name: "Öffnen" }).click();

    // Its editor: the same blocks, a preview of them alone, no settings and no publishing.
    await expect(page).toHaveURL(/\/templates\/[0-9a-f]{24}$/);
    const template = page.url();
    await expect(title(page)).toHaveText("Projekt mit Aufbau");
    await expect(page.getByRole("tab", { name: "Einstellungen" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Im Web ansehen" })).toHaveCount(0);
    await expect(preview(page).getByRole("heading", { name: "Aufbau" })).toBeVisible();
    await expect(preview(page).getByRole("heading", { level: 1 })).toHaveCount(0);
    await expect(preview(page).getByText("Zustand")).toBeVisible();
    await expect(saveStatus(page)).toHaveText("");
    await expect(saveButton(page)).toBeDisabled();

    // Typing shows in the preview and is not saved; a click there opens the form.
    await preview(page).getByRole("heading", { name: "Aufbau" }).click();
    const form = block(page, "Überschrift, Block 1");
    await form.getByRole("textbox", { name: "Text" }).fill("Technik");
    await expect(preview(page).getByRole("heading", { name: "Technik" })).toBeVisible();
    await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
    await addBlock(page, "Link-Button");
    const link = block(page, "Link-Button, Block 2");
    await link.getByRole("textbox", { name: "URL" }).fill("https://");

    // Half an address is not saved, and says so where it is; empty fields are fine.
    await openBlock(page, "Überschrift, Block 1");
    await saveButton(page).click();
    await expect(link.getByRole("textbox", { name: "URL" })).toBeFocused();
    await expect(link.getByRole("textbox", { name: "URL" })).toHaveAttribute(
      "aria-invalid",
      "true",
    );
    await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
    await link.getByRole("textbox", { name: "URL" }).fill("");
    await save(page);
    await expect(saveButton(page)).toBeDisabled();
    await page.reload();
    await expect(block(page, "Link-Button, Block 2")).toBeVisible();
    await expect(preview(page).getByRole("heading", { name: "Technik" })).toBeVisible();

    // A new subpage begins with it, …
    await page.goto(`${DASHBOARD_URL}/collections/${id}`);
    await page.getByRole("button", { name: "Unterseite anlegen" }).first().click();
    const create = page.getByRole("dialog", { name: "Unterseite anlegen" });
    await create.getByRole("textbox", { name: "Titel" }).fill("Neu");
    await create.getByRole("tab", { name: "EN" }).click();
    await create.getByRole("textbox", { name: "Titel" }).fill("New");
    await create.getByRole("combobox", { name: "Vorlage" }).click();
    await page.getByRole("option", { name: "Projekt mit Aufbau" }).click();
    await create.getByRole("button", { name: "Anlegen" }).click();
    await expect(page).toHaveURL(/\/pages\/[0-9a-f]{24}$/);
    await expect(title(page)).toHaveText("Neu");
    await expect(preview(page).getByRole("heading", { name: "Technik" })).toBeVisible();
    await expect(page.getByText("4 Blocks", { exact: true })).toBeVisible();
    // … and is on its own from there: neither changes the other.
    const own = await openBlock(page, "Überschrift, Block 1");
    await own.getByRole("textbox", { name: "Text" }).fill("Eigenes");
    await save(page);
    // Half an address is no template either: the page says what is wrong instead of asking.
    const url = (await openBlock(page, "Link-Button, Block 2")).getByRole("textbox", {
      name: "URL",
    });
    await url.fill("https://");
    await more(page, "Als Vorlage speichern");
    await expect(page.getByText("Ein Feld passt noch nicht")).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await page.keyboard.press("Escape");
    await url.fill("");
    await save(page);
    await page.goto(template);
    await expect(preview(page).getByRole("heading", { name: "Technik" })).toBeVisible();

    // The one it came from is as it was.
    await page.goto(editor);
    await expect(preview(page).getByRole("heading", { name: "Aufbau" })).toBeVisible();
    await expect(page.getByText("3 Blocks", { exact: true })).toBeVisible();

    await page.goto(settings);
    await expect(list(page).getByRole("link")).toHaveText([/Projekt mit Aufbau\s*4 Blocks · ge/]);
  });
});

test("templates: create, rename, duplicate, delete, and leave without saving", async ({ page }) => {
  test.setTimeout(180_000);
  await withCollection(page, async ({ settings }) => {
    await page.goto(settings);
    await expect(page.getByRole("tab", { name: "Vorlagen" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await onEveryDevice(page, "dashboard-templates-empty", "Noch keine Vorlagen");

    // Not without a name; then the empty template opens.
    await page.getByRole("button", { name: "Vorlage anlegen" }).click();
    const create = page.getByRole("dialog", { name: "Vorlage anlegen" });
    await create.getByRole("button", { name: "Vorlage anlegen" }).click();
    await expect(create).toContainText("Gib der Vorlage einen Namen.");
    await onEveryDevice(page, "dashboard-template-create", "Gib der Vorlage einen Namen.", {
      reload: false,
      settled: () => expect(create).toHaveCSS("opacity", "1"),
    });
    await nameField(create).fill("  Kurznotiz ");
    await page.keyboard.press("Enter");
    await expect(title(page)).toHaveText("Kurznotiz");
    await expect(page.getByText("Noch keine Blocks")).toBeVisible();

    // Leaving with changes asks, by a link and by "back"; staying keeps them.
    await addBlock(page, "Überschrift");
    const form = block(page, "Überschrift, Block 1");
    await form.getByRole("textbox", { name: "Text" }).fill("Nur deutsch");
    await page.getByRole("link", { name: "Zurück zu den Vorlagen" }).click();
    const leave = page.getByRole("dialog", { name: "Vorlage verlassen?" });
    await expect(leave).toContainText("„Kurznotiz“");
    await expect(leave.getByRole("button", { name: "Abbrechen" })).toBeFocused();
    await leave.getByRole("button", { name: "Abbrechen" }).click();
    await expect(form.getByRole("textbox", { name: "Text" })).toHaveValue("Nur deutsch");

    // Renaming saves only the name, and duplicating copies what is on the screen.
    await more(page, "Umbenennen");
    const rename = page.getByRole("dialog", { name: "Vorlage umbenennen" });
    await expect(nameField(rename)).toHaveValue("Kurznotiz");
    await nameField(rename).fill("Notiz");
    await rename.getByRole("button", { name: "Umbenennen" }).click();
    await expect(rename).toBeHidden();
    await expect(title(page)).toHaveText("Notiz");
    await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
    await more(page, "Duplizieren");
    await expect(page.getByText("„Notiz (Kopie)“ angelegt")).toBeVisible();
    await page.getByRole("link", { name: "Zurück zu den Vorlagen" }).click();
    await leave.getByRole("button", { name: "Verlassen" }).click();
    await expect(page).toHaveURL(settings);
    const rows = list(page).getByRole("link");
    await expect(rows).toHaveText([/^Notiz\s*0 Blocks/, /^Notiz \(Kopie\)\s*1 Block ·/]);

    // Without a network nothing is lost: it says so, and works once there is one.
    await rows.nth(1).click();
    await expect(title(page)).toHaveText("Notiz (Kopie)");
    await openBlock(page, "Überschrift, Block 1");
    await form.getByRole("textbox", { name: "Text" }).fill("Offline");
    await page.context().setOffline(true);
    await saveButton(page).click();
    await expect(page.getByText("Keine Verbindung", { exact: false }).first()).toBeVisible();
    await more(page, "Umbenennen");
    await rename.getByRole("button", { name: "Umbenennen" }).click();
    await expect(rename.getByRole("alert")).toBeVisible();
    await rename.getByRole("button", { name: "Abbrechen" }).click();
    await expect(form.getByRole("textbox", { name: "Text" })).toHaveValue("Offline");
    await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
    await page.context().setOffline(false);
    await save(page);
    // Saved, leaving asks nothing; the list is by name, whatever changed last.
    await page.getByRole("link", { name: "Zurück zu den Vorlagen" }).click();
    await expect(page).toHaveURL(settings);
    await more(page, "Umbenennen", "Aktionen für Notiz (Kopie)");
    await nameField(rename).fill("Ärger mit dem Netz");
    await page.keyboard.press("Enter");
    await expect(rename).toBeHidden();
    await more(page, "Duplizieren", "Aktionen für Notiz");
    await expect(rows).toHaveText([/^Ärger mit/, /^Notiz\s*0/, /^Notiz \(Kopie\)/]);
    await onEveryDevice(page, "dashboard-templates", "Notiz");

    // Deleting asks, in the list and in the editor, which leads back to the list.
    await more(page, "Löschen", "Aktionen für Notiz (Kopie)");
    const remove = page.getByRole("dialog", { name: "„Notiz (Kopie)“ löschen?" });
    await expect(remove).toContainText("Unterseiten, die daraus entstanden sind, bleiben.");
    await expect(remove.getByRole("button", { name: "Abbrechen" })).toBeFocused();
    await onEveryDevice(page, "dashboard-template-delete", "„Notiz (Kopie)“ löschen?", {
      reload: false,
      settled: () => expect(remove).toHaveCSS("opacity", "1"),
    });
    await remove.getByRole("button", { name: "Löschen" }).click();
    await expect(rows).toHaveCount(2);
    await rows.nth(1).click();
    await expect(title(page)).toHaveText("Notiz");
    const deleted = page.url();
    await addBlock(page, "Trenner/Abstand");
    await more(page, "Löschen");
    await page
      .getByRole("dialog", { name: "„Notiz“ löschen?" })
      .getByRole("button", { name: "Löschen" })
      .click();
    await expect(page).toHaveURL(settings);
    await expect(rows).toHaveText([/^Ärger mit/]);
    await page.goto(deleted);
    await expect(page.getByRole("alert")).toContainText("Vorlage");
  });
});

test("the editor of a template on every device", async ({ page }) => {
  test.setTimeout(120_000);
  await withCollection(page, async ({ id }) => {
    const template = await api(page, "post", `/collections/${id}/templates`, {
      name: "Projekt",
      blocks: BLOCKS,
    });
    const editor = `${DASHBOARD_URL}/collections/${id}/templates/${template.id}`;
    await page.goto(editor);
    const form = await openBlock(page, "Überschrift, Block 1");
    await form.getByRole("textbox", { name: "Text" }).fill("Aufbau");
    await onEveryDevice(page, "dashboard-template", "Projekt", {
      reload: false,
      settled: async () => {
        await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
        if (page.viewportSize()!.width < 1150) return;
        await expect(preview(page).getByRole("heading", { name: "Aufbau" })).toBeVisible();
      },
    });
    await save(page);

    // Narrow, the preview is a tab; a click in it leads back to the block.
    await page.setViewportSize(DEVICES.iphone);
    await page.getByRole("tab", { name: "Vorschau" }).click();
    await expect(page).toHaveURL(`${editor}?tab=preview`);
    await onEveryDevice(page, "dashboard-template-preview", "Projekt", {
      settled: () => expect(preview(page).getByRole("heading", { name: "Aufbau" })).toBeVisible(),
    });
    await preview(page).getByText("Worum geht es?").click();
    await expect(page).toHaveURL(editor);
    await expect(block(page, "Markdown, Block 2")).toBeVisible();
    await blockAction(page, "Markdown, Block 2", "Löschen");
    await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
    // Taken back, there is nothing to save.
    await page.getByRole("button", { name: "Rückgängig" }).click();
    await expect(saveStatus(page)).toHaveText("");
  });
});
