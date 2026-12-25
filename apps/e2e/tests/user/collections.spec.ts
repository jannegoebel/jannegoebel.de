import { expect, type Page, test } from "@playwright/test";
import { onEveryDevice } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";

// Collections change the website's navigation, so they are made here in the user project, alone,
// and deleted again before the navigation test runs.

const COLLECTIONS = `${API_URL}/internal/v1/collections`;

async function navigationOrder(page: Page): Promise<string[]> {
  const response = await page.request.get(`${API_URL}/internal/v1/navigation`);
  return (await response.json()).data.entries.map(
    (entry: { kind: string; key: string; id?: string }) => entry.id ?? entry.key,
  );
}

/** Creates a collection through the dialog the sidebar opens; returns its id. */
async function createCollection(
  page: Page,
  type: "Singleton" | "Multiton",
  label: { de: string; en: string },
) {
  await page.getByRole("complementary").getByRole("button", { name: "Collection anlegen" }).click();
  const dialog = page.getByRole("dialog", { name: "Collection anlegen" });
  await dialog.getByRole("radio", { name: type }).check();
  await dialog.getByRole("textbox", { name: "Label", exact: true }).fill(label.de);
  await dialog.getByRole("button", { name: "Anlegen" }).click();
  // Both languages are needed: the English tab carries the dot.
  await expect(dialog.getByText("Englische Fassung fehlt").first()).toBeVisible();
  await dialog
    .getByRole("tablist", { name: "Label: Sprache" })
    .getByRole("tab", { name: /EN/ })
    .click();
  await dialog.getByRole("textbox", { name: "Label", exact: true }).fill(label.en);
  await dialog.getByRole("button", { name: "Anlegen" }).click();
  // A multiton opens its subpages, a singleton its page.
  await expect(page).toHaveURL(/\/collections\/[0-9a-f]{24}(\/pages\/[0-9a-f]{24})?$/);
  await expect(page.getByText(`„${label.de}“ angelegt`)).toBeVisible();
  return /collections\/([0-9a-f]{24})/.exec(page.url())![1]!;
}

test("collections: create, set up, sort by keyboard and delete", async ({ page }) => {
  // Four screens on every device in both themes take their time.
  test.setTimeout(120_000);
  const stamp = Date.now().toString(36);
  const ids: string[] = [];
  try {
    await page.goto(`${DASHBOARD_URL}/`);
    const projects = await createCollection(page, "Multiton", {
      de: `Projekte ${stamp}`,
      en: `Projects ${stamp}`,
    });
    ids.push(projects);

    // A first subpage: a draft at the end of the list, its slug from the title.
    await expect(page.getByText("Noch keine Unterseite")).toBeVisible();
    await page.getByRole("button", { name: "Unterseite anlegen" }).first().click();
    const create = page.getByRole("dialog", { name: "Unterseite anlegen" });
    await create.getByRole("textbox", { name: "Titel", exact: true }).fill("Personal v2");
    await create.getByRole("button", { name: "Anlegen" }).click();
    await expect(create.getByText("Englische Fassung fehlt")).toBeVisible();
    await create
      .getByRole("tablist", { name: "Titel: Sprache" })
      .getByRole("tab", { name: /EN/ })
      .click();
    await create.getByRole("textbox", { name: "Titel", exact: true }).fill("Personal v2");
    await create.getByRole("button", { name: "Anlegen" }).click();
    await expect(page.getByText("„Personal v2“ angelegt")).toBeVisible();
    // The new subpage opens in the editor; back leads to the list.
    await expect(page).toHaveURL(new RegExp(`/collections/${projects}/pages/[0-9a-f]{24}$`));
    await expect(page.getByRole("heading", { name: "Personal v2" })).toBeVisible();
    await page.getByRole("link", { name: `Zurück zu Projekte ${stamp}` }).click();
    const row = page.getByRole("row", { name: /Personal v2/ });
    await expect(row).toContainText(`/projekte-${stamp}/personal-v2`);
    await expect(row).toContainText("Entwurf");

    await page.getByRole("link", { name: "Einstellungen" }).click();
    await expect(page).toHaveURL(`${DASHBOARD_URL}/collections/${projects}/settings`);
    await expect(page.getByRole("textbox", { name: "Slug", exact: true })).toHaveValue(
      `projekte-${stamp}`,
    );
    await expect(page.getByRole("textbox", { name: "Schlüssel", exact: true })).toHaveValue(
      `projekte-${stamp}`,
    );
    await expect(
      page.getByRole("complementary").getByRole("link", { name: `Projekte ${stamp}` }),
    ).toHaveAttribute("aria-current", "page");

    // A select with two options, the first one green.
    await page.getByRole("tab", { name: "Eigenschaften" }).click();
    await expect(page).toHaveURL(/tab=properties/);
    await page.getByRole("button", { name: "Eigenschaft", exact: true }).click();
    const add = page.getByRole("dialog", { name: "Eigenschaft anlegen" });
    await add.getByRole("radio", { name: "Auswahl" }).check();
    await add.getByRole("button", { name: "Weiter" }).click();
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Status");
    await page.getByRole("button", { name: "Option", exact: true }).click();
    await page.getByRole("button", { name: "Option", exact: true }).click();
    await page.getByRole("textbox", { name: "Label der Option 1", exact: true }).fill("live");
    await page.getByRole("textbox", { name: "Label der Option 2", exact: true }).fill("pausiert");
    await page.getByRole("combobox", { name: "Farbe von live" }).click();
    await page.getByRole("option", { name: "Grün", exact: true }).click();
    await page.getByRole("button", { name: "Speichern" }).click();
    // The English name is missing first.
    await expect(page.getByText("Englische Fassung fehlt")).toBeVisible();
    await page
      .getByRole("tablist", { name: "Name: Sprache" })
      .getByRole("tab", { name: /EN/ })
      .click();
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Status");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("„Status“ gespeichert")).toBeVisible();
    await expect(page.getByRole("main")).toContainText("Auswahl · 2 Optionen");
    const stored = await (await page.request.get(`${COLLECTIONS}/${projects}`)).json();
    expect(stored.data.properties).toEqual([
      {
        id: "status",
        name: { de: "Status", en: "Status" },
        type: "select",
        translatable: false,
        options: [
          { id: "live", label: { de: "live", en: "live" }, color: "green" },
          { id: "pausiert", label: { de: "pausiert", en: "pausiert" }, color: "neutral" },
        ],
      },
    ]);
    // Unsaved changes are not lost without a question.
    const name = page.getByRole("textbox", { name: "Name", exact: true });
    await name.fill("Status neu");
    await page.getByRole("button", { name: "Eigenschaft", exact: true }).click();
    const discard = page.getByRole("dialog", { name: "Änderungen an „Status“ verwerfen?" });
    await discard.getByRole("button", { name: "Abbrechen" }).click();
    await expect(name).toHaveValue("Status neu");
    await page.getByRole("button", { name: "Eigenschaft", exact: true }).click();
    await discard.getByRole("button", { name: "Verwerfen" }).click();
    await page
      .getByRole("dialog", { name: "Eigenschaft anlegen" })
      .getByRole("button", { name: "Abbrechen" })
      .click();
    await name.fill("Status");
    await onEveryDevice(page, "dashboard-collection-properties", "Status");

    // The status filters the overview.
    await page.getByRole("tab", { name: "Liste" }).click();
    await page.getByRole("combobox", { name: "Filter" }).click();
    await page.getByRole("option", { name: "Status" }).click();
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
    await onEveryDevice(page, "dashboard-collection-list", "Auf Karten");
    await page.getByRole("tab", { name: "Eigenschaften" }).click();
    await expect(page.getByRole("main")).toContainText("Auswahl · 2 Optionen · Filter");

    await page.getByRole("tab", { name: "Allgemein" }).click();
    await onEveryDevice(page, "dashboard-collection-general", "Schlüssel");

    const about = await createCollection(page, "Singleton", {
      de: `Über mich ${stamp}`,
      en: `About ${stamp}`,
    });
    ids.push(about);
    // A singleton is its page; its settings are in the menu and have no properties.
    await expect(page.getByRole("heading", { name: `Über mich ${stamp}` })).toBeVisible();
    await page.getByRole("button", { name: "Weitere Aktionen" }).click();
    await page.getByRole("menuitem", { name: "Einstellungen der Collection" }).click();
    await expect(page).toHaveURL(`${DASHBOARD_URL}/collections/${about}/settings`);
    await expect(page.getByRole("tab", { name: "Eigenschaften" })).toHaveCount(0);

    // The newest collection comes last; the keyboard moves it up by one.
    await page.goto(`${DASHBOARD_URL}/navigation`);
    const before = await navigationOrder(page);
    expect(before.slice(-2)).toEqual([projects, about]);
    const grip = page.getByRole("button", { name: `Über mich ${stamp} verschieben` });
    // Each step waits for what a screen reader hears.
    const count = before.length;
    const live = (text: string) => page.getByText(text, { exact: true });
    await grip.focus();
    await page.keyboard.press("Space");
    // Picked up, it reports where it is at once.
    await expect(live(`Über mich ${stamp} auf Position ${count} von ${count}.`)).toBeAttached();
    // dnd-kit listens for the arrows a moment after the pickup; a press before that is lost.
    const moved = live(`Über mich ${stamp} auf Position ${count - 1} von ${count}.`);
    await expect(async () => {
      if ((await moved.count()) === 0) await page.keyboard.press("ArrowUp");
      await expect(moved).toBeAttached({ timeout: 500 });
    }).toPass();
    await page.keyboard.press("Space");
    await expect(
      live(`Über mich ${stamp} abgelegt auf Position ${count - 1} von ${count}.`),
    ).toBeAttached();
    await expect
      .poll(() => navigationOrder(page))
      .toEqual([...before.slice(0, -2), about, projects]);
    await page.reload();
    await expect(page.getByRole("switch", { name: `Über mich ${stamp} sichtbar` })).toBeVisible();
    const rows = await page.getByRole("main").getByRole("listitem").allTextContents();
    expect(rows.findIndex((row) => row.includes(`Über mich ${stamp}`))).toBe(
      rows.findIndex((row) => row.includes(`Projekte ${stamp}`)) - 1,
    );
    const visible = page.getByRole("switch", { name: `Über mich ${stamp} sichtbar` });
    await expect(visible).not.toBeChecked();
    await visible.click();
    await expect(visible).toBeChecked();
    await expect(page.getByRole("switch", { name: "Home sichtbar" })).toBeDisabled();
    await onEveryDevice(page, "dashboard-navigation-collections", "Modul · fest");
    await visible.click();
    await expect(visible).not.toBeChecked();

    // The list shows the status the overview filters by; deleting a subpage names its versions.
    await page.goto(`${DASHBOARD_URL}/collections/${projects}`);
    await expect(page.getByRole("columnheader", { name: "Status" })).toBeVisible();
    await onEveryDevice(page, "dashboard-collection-subpages", "Personal v2");
    await page.getByRole("button", { name: "Aktionen für Personal v2" }).click();
    await page.getByRole("menuitem", { name: "Löschen" }).click();
    const deletePage = page.getByRole("dialog", { name: "„Personal v2“ löschen?" });
    await expect(deletePage).toContainText("0 Versionen");
    await deletePage.getByRole("button", { name: "Löschen" }).click();
    await expect(page.getByText("„Personal v2“ gelöscht")).toBeVisible();
    await expect(page.getByText("Noch keine Unterseite")).toBeVisible();

    // Deleting: the singleton with its page, then the empty multiton.
    for (const [id, label] of [
      [about, `Über mich ${stamp}`],
      [projects, `Projekte ${stamp}`],
    ] as const) {
      await page.goto(`${DASHBOARD_URL}/collections/${id}/settings`);
      await page.getByRole("button", { name: "Collection löschen" }).click();
      const dialog = page.getByRole("dialog", { name: `„${label}“ löschen?` });
      await dialog.getByRole("button", { name: "Collection löschen" }).click();
      await expect(page).toHaveURL(`${DASHBOARD_URL}/contents`);
      await expect(page.getByText(`„${label}“ gelöscht`)).toBeVisible();
    }
    expect(await navigationOrder(page)).toEqual(before.slice(0, -2));
  } finally {
    // Left over after a failure, the collections would change the next tests' navigation.
    const headers = { origin: DASHBOARD_URL };
    for (const id of ids) {
      const pages = await page.request.get(`${COLLECTIONS}/${id}/pages`);
      for (const { id: pageId } of pages.ok() ? (await pages.json()).data : []) {
        await page.request.delete(`${API_URL}/internal/v1/pages/${pageId}`, { headers });
      }
      await page.request.delete(`${COLLECTIONS}/${id}`, { headers });
    }
  }
});

test("collections: forms start with what is stored, not with what was seen before", async ({
  page,
}) => {
  test.setTimeout(60_000);
  const stamp = Date.now().toString(36);
  const label = `Stand ${stamp}`;
  const headers = { origin: DASHBOARD_URL };
  let id: string | null = null;
  try {
    await page.goto(`${DASHBOARD_URL}/`);
    id = await createCollection(page, "Multiton", { de: label, en: `State ${stamp}` });
    // The toast's action works although its dialog is gone.
    await expect(page.getByRole("main").getByText("ausgeblendet")).toBeVisible();
    await page.getByRole("button", { name: "Einblenden" }).click();
    await expect(page.getByRole("main").getByText("ausgeblendet")).toBeHidden();

    // Hidden on the navigation page, the settings seen before do not show it again.
    const visible = page.getByRole("switch", { name: "In der Navigation sichtbar" });
    await page.getByRole("link", { name: "Einstellungen" }).click();
    await expect(visible).toBeChecked();
    const sidebar = page.getByRole("complementary");
    await sidebar.getByRole("link", { name: "Navigation" }).click();
    const entry = page.getByRole("switch", { name: `${label} sichtbar` });
    await entry.click();
    await expect(entry).not.toBeChecked();
    await expect(entry).toBeEnabled();
    await sidebar.getByRole("link", { name: label }).click();
    await page.getByRole("link", { name: "Einstellungen" }).click();
    await expect(visible).not.toBeChecked();

    // A property called "New" is not taken for an unsaved one.
    await page.getByRole("tab", { name: "Eigenschaften" }).click();
    await page.getByRole("button", { name: "Eigenschaft", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Weiter" }).click();
    const name = page.getByRole("textbox", { name: "Name", exact: true });
    const names = page.getByRole("tablist", { name: "Name: Sprache" });
    await name.fill("New");
    await names.getByRole("tab", { name: /EN/ }).click();
    await name.fill("New");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("„New“ gespeichert")).toBeVisible();
    await expect(name).toHaveValue("New");

    // Changed elsewhere since it was open, a page is loaded anew and can be saved.
    const api = `${API_URL}/internal/v1`;
    const made = await page.request.post(`${api}/collections/${id}/pages`, {
      headers,
      data: { title: { de: "Seite", en: "Page" } },
    });
    const subpage = (await made.json()).data;
    await page.goto(`${DASHBOARD_URL}/collections/${id}`);
    await page.getByRole("link", { name: "Seite", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Seite" })).toBeVisible();
    await page.getByRole("link", { name: `Zurück zu ${label}` }).click();
    const { meta, ...content } = subpage.draft;
    const saved = await page.request.put(`${api}/pages/${subpage.id}/draft`, {
      headers,
      data: {
        revision: subpage.revision,
        content: { ...content, meta: { ...meta, title: { de: "Neue Seite", en: "New page" } } },
      },
    });
    expect(saved.status()).toBe(200);
    await page.getByRole("link", { name: /Seite$/ }).click();
    await expect(page.getByRole("heading", { name: "Neue Seite" })).toBeVisible();
  } finally {
    if (id) {
      const pages = await page.request.get(`${COLLECTIONS}/${id}/pages`);
      for (const each of pages.ok() ? (await pages.json()).data : []) {
        await page.request.delete(`${API_URL}/internal/v1/pages/${each.id}`, { headers });
      }
      await page.request.delete(`${COLLECTIONS}/${id}`, { headers });
    }
  }
});
