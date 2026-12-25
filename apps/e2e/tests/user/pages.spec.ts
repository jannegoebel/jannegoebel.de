import { expect, type Page, test } from "@playwright/test";
import { onEveryDevice } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";

// A collection of its own, hidden and deleted at the end; in the user project like the others,
// because collections change the website's navigation.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };

async function api(page: Page, method: "post" | "put" | "delete", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}`).toBe(true);
  return (await response.json()).data;
}

/** The field's input in the language its tabs show. */
const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const saveStatus = (page: Page) => page.locator('[data-slot="save-status"]');
const languageTab = (page: Page, name: string, language: "DE" | "EN") =>
  page.getByRole("tablist", { name: `${name}: Sprache` }).getByRole("tab", { name: language });

test("pages: edit, save, publish, discard and unpublish; a second tab is a conflict", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const stamp = Date.now().toString(36);
  const collection = await api(page, "post", "/collections", {
    type: "multiton",
    label: { de: `Seiten ${stamp}`, en: `Pages ${stamp}` },
    slug: { de: `seiten-${stamp}`, en: `pages-${stamp}` },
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
        { id: "featured", name: { de: "Hervorgehoben", en: "Featured" }, type: "boolean" },
      ],
    });
    const subpage = await api(page, "post", `/collections/${collection.id}/pages`, {
      title: { de: "Personal v2", en: "Personal v2" },
    });
    const editor = `${DASHBOARD_URL}/collections/${collection.id}/pages/${subpage.id}`;

    // From the list into the editor, by the title or the menu.
    await page.goto(`${DASHBOARD_URL}/collections/${collection.id}`);
    await page.getByRole("button", { name: "Aktionen für Personal v2" }).click();
    await page.getByRole("menuitem", { name: "Öffnen" }).click();
    await expect(page).toHaveURL(editor);
    await expect(page.getByText("Noch keine Blocks")).toBeVisible();

    // A teaser in German only: unsaved, then saved and still incomplete.
    await page.getByRole("tab", { name: "Einstellungen" }).click();
    await expect(page).toHaveURL(`${editor}?tab=settings`);
    await field(page, "Teaser").fill("Die zweite Version meiner Website.");
    await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
    await page.getByRole("combobox", { name: "Status" }).click();
    await page.getByRole("option", { name: "live" }).click();
    // Yes, no, or no value at all.
    const featured = page.getByRole("group", { name: "Hervorgehoben" });
    await expect(featured.getByRole("button", { name: "Keine Angabe" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await featured.getByRole("button", { name: "Ja" }).click();
    await expect(featured.getByRole("button", { name: "Ja" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await page.getByRole("button", { name: "Speichern" }).first().click();
    await expect(page.getByText("Der Entwurf ist gesichert.", { exact: false })).toBeVisible();
    await expect(saveStatus(page)).toHaveText("Gespeichert");
    const warning = page.getByRole("alert").filter({ hasText: "Englische Fassung unvollständig" });
    await expect(warning).toContainText("1 Feld fehlt: Teaser in den Einstellungen.");
    await onEveryDevice(page, "dashboard-page-settings", "Metadaten");

    // Publishing lists what is missing and leads there.
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    const incomplete = page.getByRole("dialog", { name: "Noch nicht vollständig" });
    await expect(incomplete).toContainText("Einstellungen · Teaser (EN)");
    await incomplete.getByRole("button", { name: "Zum Feld: Einstellungen · Teaser (EN)" }).click();
    await expect(incomplete).toBeHidden();
    await expect(languageTab(page, "Teaser", "EN")).toHaveAttribute("aria-selected", "true");
    await expect(field(page, "Teaser")).toBeFocused();
    await page.keyboard.type("The second version of my website.");
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    await expect(page.getByText("Personal v2 ist jetzt online.")).toBeVisible();
    await expect(page.getByRole("main").getByText("Veröffentlicht", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Veröffentlichen" })).toBeDisabled();
    await expect(warning).toBeHidden();

    // A new slug after publishing redirects; discarding goes back to what is published.
    await languageTab(page, "Slug", "DE").click();
    await field(page, "Slug").fill("personal-website");
    await expect(page.getByRole("main")).toContainText(
      `/seiten-${stamp}/personal-v2 leitet nach dem Veröffentlichen hierher weiter.`,
    );
    await page.getByRole("button", { name: "Speichern" }).first().click();
    await expect(page.getByRole("main").getByText("Geändert", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Weitere Aktionen" }).click();
    await page.getByRole("menuitem", { name: "Verwerfen" }).click();
    const discard = page.getByRole("dialog", { name: "Entwurf verwerfen?" });
    await expect(discard).toBeVisible();
    await discard.getByRole("button", { name: "Verwerfen" }).click();
    await expect(page.getByText("Entwurf verworfen")).toBeVisible();
    await expect(field(page, "Slug")).toHaveValue("personal-v2");
    await expect(page.getByRole("main").getByText("Veröffentlicht", { exact: true })).toBeVisible();

    // Leaving with unsaved changes asks; the browser keeps them for the next visit.
    await field(page, "Teaser").fill("Nicht gespeichert.");
    await page.getByRole("link", { name: `Zurück zu Seiten ${stamp}` }).click();
    const leave = page.getByRole("dialog", { name: "Seite verlassen?" });
    await leave.getByRole("button", { name: "Abbrechen" }).click();
    await expect(page).toHaveURL(`${editor}?tab=settings`);
    await page.getByRole("link", { name: `Zurück zu Seiten ${stamp}` }).click();
    await leave.getByRole("button", { name: "Verlassen" }).click();
    await expect(page).toHaveURL(`${DASHBOARD_URL}/collections/${collection.id}`);
    await page.goto(`${editor}?tab=settings`);
    const backup = page.getByRole("alert").filter({ hasText: "Ungespeicherte Änderungen von" });
    await expect(backup).toContainText(
      "Dieser Browser hat einen Stand, der nicht gespeichert wurde.",
    );
    await expect(field(page, "Teaser")).toHaveValue("Die zweite Version meiner Website.");
    await backup.getByRole("button", { name: "Wiederherstellen" }).click();
    await expect(field(page, "Teaser")).toHaveValue("Nicht gespeichert.");
    await expect(backup).toBeHidden();

    // Saved in a second tab meanwhile, this tab's save is a conflict until it reloads.
    const other = await page.context().newPage();
    await other.goto(`${editor}?tab=settings`);
    // The second tab is offered the same copy; it saves something else.
    await other.getByRole("button", { name: "Verwerfen" }).click();
    await field(other, "Teaser").fill("Aus dem zweiten Tab.");
    await other.getByRole("button", { name: "Speichern" }).first().click();
    await expect(saveStatus(other)).toHaveText("Gespeichert");
    await other.close();
    await page.getByRole("button", { name: "Speichern" }).first().click();
    const conflict = page.getByRole("alert").filter({ hasText: "Woanders geändert" });
    await expect(conflict).toBeVisible();
    await expect(page.getByRole("button", { name: "Veröffentlichen" })).toBeDisabled();
    await conflict.getByRole("button", { name: "Neu laden" }).click();
    await expect(field(page, "Teaser")).toHaveValue("Aus dem zweiten Tab.");
    // What this tab had is offered again, with a word that the page changed since.
    await expect(
      page.getByRole("alert").filter({ hasText: "Die Seite wurde seitdem woanders gespeichert" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Verwerfen" }).click();

    // A property deleted meanwhile is a conflict, too; what was typed can be saved after it.
    const [status] = (await (await page.request.get(`${API}/collections/${collection.id}`)).json())
      .data.properties;
    await expect(featured).toBeVisible();
    await api(page, "put", `/collections/${collection.id}/properties`, { properties: [status] });
    await field(page, "Teaser").fill("Nach der Eigenschaft.");
    await page.getByRole("button", { name: "Speichern" }).first().click();
    await conflict.getByRole("button", { name: "Neu laden" }).click();
    await expect(featured).toBeHidden();
    await page.getByRole("button", { name: "Wiederherstellen" }).click();
    await expect(field(page, "Teaser")).toHaveValue("Nach der Eigenschaft.");
    await page.getByRole("button", { name: "Speichern" }).first().click();
    await expect(saveStatus(page)).toHaveText("Gespeichert");

    // Unpublishing leaves a draft; deleting goes back to the list.
    await page.getByRole("button", { name: "Weitere Aktionen" }).click();
    await page.getByRole("menuitem", { name: "Veröffentlichung zurücknehmen" }).click();
    await page
      .getByRole("dialog", { name: "„Personal v2“ zurücknehmen?" })
      .getByRole("button", { name: "Veröffentlichung zurücknehmen" })
      .click();
    await expect(page.getByText("Nicht mehr auf der Website")).toBeVisible();
    await expect(page.getByRole("main").getByText("Entwurf", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Inhalt" }).click();
    await onEveryDevice(page, "dashboard-page-content", "Noch keine Blocks");
    await page.getByRole("button", { name: "Weitere Aktionen" }).click();
    await page.getByRole("menuitem", { name: "Löschen" }).click();
    const remove = page.getByRole("dialog", { name: "„Personal v2“ löschen?" });
    await expect(remove).toContainText("1 Version");
    await remove.getByRole("button", { name: "Löschen" }).click();
    await expect(page).toHaveURL(`${DASHBOARD_URL}/collections/${collection.id}`);
    await expect(page.getByText("Noch keine Unterseite")).toBeVisible();
  } finally {
    const pages = await page.request.get(`${API}/collections/${collection.id}/pages`);
    for (const { id } of pages.ok() ? (await pages.json()).data : []) {
      await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
    }
    await page.request.delete(`${API}/collections/${collection.id}`, { headers: HEADERS });
  }
});
