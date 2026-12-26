import { expect, type Page, test } from "@playwright/test";
import { block, openBlock } from "../../src/blocks.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { save, saveStatus } from "../../src/editor.ts";
import { API_URL, DASHBOARD_URL, WEBSITE_URL } from "../../src/environment.ts";

// The versions of a page: the list instead of the tabs, a version in the preview, and back as the
// draft. In the user project, because visible collections change every page's navigation.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (text: string) => ({ de: text, en: text });
const heading = (text: string) => ({ id: "first", type: "heading", text: both(text), level: 2 });
const TEXT = { id: "second", type: "markdown", source: both("Ein Absatz.") };

async function api(page: Page, method: "post" | "put" | "patch", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

type Versioned = {
  editor: string;
  overview: string;
  /** The slug's prefix of the page on the website. */
  prefix: string;
};

/**
 * Runs with a subpage published three times: 1 "Anfang", 2 a new title and one more block,
 * 3 a new slug and a property. Deletes its collection at the end.
 */
async function withVersions(page: Page, run: (versioned: Versioned) => Promise<void>) {
  const stamp = Date.now().toString(36);
  const collection = await api(page, "post", "/collections", {
    type: "multiton",
    label: both(`Versionen ${stamp}`),
    slug: both(`versionen-${stamp}`),
  });
  try {
    await api(page, "patch", `/collections/${collection.id}`, { visible: true });
    await api(page, "put", `/collections/${collection.id}/properties`, {
      properties: [{ id: "featured", name: both("Hervorgehoben"), type: "boolean" }],
    });
    const subpage = await api(page, "post", `/collections/${collection.id}/pages`, {
      title: both("Anfang"),
    });
    const meta = { ...subpage.draft.meta, teaser: both("Teaser") };
    let { revision } = subpage;
    for (const content of [
      { meta, properties: {}, blocks: [heading("Erste Fassung")] },
      {
        meta: { ...meta, title: both("Mitte") },
        properties: {},
        blocks: [heading("Zweite Fassung"), TEXT],
      },
      {
        meta: { ...meta, title: both("Mitte"), slug: both("neue-adresse") },
        properties: { featured: true },
        blocks: [heading("Zweite Fassung"), TEXT],
      },
    ]) {
      const saved = await api(page, "put", `/pages/${subpage.id}/draft`, { revision, content });
      const published = await api(page, "post", `/pages/${subpage.id}/publish`, {
        revision: saved.revision,
      });
      revision = published.revision;
    }
    await run({
      editor: `${DASHBOARD_URL}/collections/${collection.id}/pages/${subpage.id}`,
      overview: `${WEBSITE_URL}/versionen-${stamp}`,
      prefix: `/versionen-${stamp}`,
    });
  } finally {
    await page.context().setOffline(false);
    const pages = await page.request.get(`${API}/collections/${collection.id}/pages`);
    for (const { id } of pages.ok() ? (await pages.json()).data : []) {
      await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
    }
    await page.request.delete(`${API}/collections/${collection.id}`, { headers: HEADERS });
  }
}

const preview = (page: Page) => page.frameLocator('iframe[title^="Vorschau der Seite auf"]');
const list = (page: Page) => page.getByRole("list", { name: "Versionen" });
/** 0 is the draft, 1 the latest version. */
const row = (page: Page, index: number) => list(page).getByRole("button").nth(index);
const strip = (page: Page) => page.locator('[data-slot="version-strip"]');
const publish = (page: Page) => page.getByRole("button", { name: "Veröffentlichen" });
const toggle = (page: Page) => page.getByRole("button", { name: "Versionen", exact: true });

test("look at the first of three versions, restore it, and publish it again", async ({ page }) => {
  test.setTimeout(120_000);
  await withVersions(page, async ({ editor, overview, prefix }) => {
    // Something that is in no version: on its way to the API when the versions open.
    await page.goto(editor);
    const form = await openBlock(page, "Überschrift, Block 1");
    await form.getByRole("textbox", { name: "Text" }).fill("Dritte Fassung");
    await toggle(page).click();
    await expect(page).toHaveURL(/\?versions=true$/);
    await expect(toggle(page)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("tab", { name: "Inhalt" })).toBeHidden();

    // The list: the draft, then every publication with what changed in it.
    await expect(list(page).getByRole("button")).toHaveCount(4);
    await expect(row(page, 0)).toContainText("Entwurf");
    await expect(row(page, 0)).toContainText("nicht veröffentlicht");
    await expect(row(page, 0)).toHaveAttribute("aria-current", "true");
    await expect(row(page, 1)).toContainText("2 Blocks · Eigenschaften, Einstellungen");
    await expect(row(page, 1)).toContainText("Veröffentlicht");
    await expect(row(page, 2)).toContainText("2 Blocks · Titel, Blocks");
    await expect(row(page, 2)).not.toContainText("Veröffentlicht");
    await expect(row(page, 3)).toContainText("1 Block · Erste Version");
    // The draft is what the preview still shows, and what publishing would publish.
    await expect(preview(page).getByRole("heading", { name: "Dritte Fassung" })).toBeVisible();
    await expect(saveStatus(page)).toHaveText("Gespeichert");
    await expect(publish(page)).toBeEnabled();

    // A version instead: nothing to publish, nothing to click, no way to the website.
    await row(page, 3).click();
    await expect(row(page, 3)).toHaveAttribute("aria-current", "true");
    await expect(row(page, 0)).not.toHaveAttribute("aria-current");
    await expect(strip(page)).toContainText(/Version vom \d\d\.\d\d\.\d{4}, \d\d:\d\d/);
    const first = preview(page).getByRole("heading", { name: "Erste Fassung" });
    await expect(first).toBeVisible();
    await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Anfang");
    await expect(publish(page)).toBeDisabled();
    await expect(page.getByRole("button", { name: "Im Web ansehen" })).toHaveCount(0);
    await first.click();
    await expect(list(page)).toBeVisible();
    // All devices and languages, and an address that keeps it.
    await page.getByRole("tab", { name: "iPhone" }).click();
    await page.reload();
    await expect(first).toBeVisible();
    await expect(page.getByText("402 × 874")).toBeVisible();
    await expect(row(page, 3)).toHaveAttribute("aria-current", "true");

    // Back to the draft: the editor is as it was, and the focus is where the versions opened.
    await strip(page).getByRole("button", { name: "Zurück zum Entwurf" }).click();
    await expect(page).toHaveURL(editor);
    await expect(toggle(page)).toBeFocused();
    await expect(preview(page).getByRole("heading", { name: "Dritte Fassung" })).toBeVisible();

    // Restoring asks, and tells what goes and what stays.
    await toggle(page).click();
    await row(page, 3).click();
    await strip(page).getByRole("button", { name: "Als Entwurf wiederherstellen" }).click();
    const question = page.getByRole("dialog", { name: "Version wiederherstellen?" });
    await expect(question).toContainText("Unveröffentlichte Änderungen gehen verloren.");
    await expect(question).toContainText(`Die Adresse bleibt ${prefix}/neue-adresse`);
    await question.getByRole("button", { name: "Abbrechen" }).click();
    await expect(question).toBeHidden();
    await expect(first).toBeVisible();
    await strip(page).getByRole("button", { name: "Als Entwurf wiederherstellen" }).click();
    await question.getByRole("button", { name: "Als Entwurf wiederherstellen" }).click();
    await expect(page.getByText(/^Version vom .* wiederhergestellt$/)).toBeVisible();
    await expect(page).toHaveURL(editor);
    await expect(toggle(page)).toBeFocused();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anfang");
    await expect(page.getByRole("main").getByText("Geändert", { exact: true })).toBeVisible();
    await expect(first).toBeVisible();
    const restored = await openBlock(page, "Überschrift, Block 1");
    await expect(restored.getByRole("textbox", { name: "Text" })).toHaveValue("Erste Fassung");

    // The website still shows the third one. What is typed next is saved as ever.
    const outside = await page.context().browser()!.newContext();
    const website = await outside.newPage();
    await website.goto(`${overview}/neue-adresse`);
    await expect(website.getByRole("heading", { name: "Zweite Fassung" })).toBeVisible();
    await restored.getByRole("textbox", { name: "Text" }).fill("Erste Fassung, neu");
    await save(page);
    await publish(page).click();
    await expect(page.getByText("Anfang ist jetzt online.")).toBeVisible();
    await expect(async () => {
      await website.reload();
      await expect(website.getByRole("heading", { name: "Erste Fassung, neu" })).toBeVisible({
        timeout: 1_000,
      });
    }).toPass({ timeout: 20_000 });
    await expect(website.getByRole("heading", { level: 1 })).toHaveText("Anfang");
    await expect(website).toHaveURL(`${overview}/neue-adresse`);
    await outside.close();

    // It is a version now, too; without changes since, restoring loses nothing.
    await toggle(page).click();
    await expect(list(page).getByRole("button")).toHaveCount(5);
    await expect(row(page, 0)).toContainText("wie veröffentlicht");
    await expect(row(page, 1)).toContainText("1 Block · Titel, Blocks, Eigenschaften");
    await expect(row(page, 1)).toContainText("Veröffentlicht");
    await row(page, 2).click();
    await strip(page).getByRole("button", { name: "Als Entwurf wiederherstellen" }).click();
    await expect(question).toContainText("Der Entwurf wird durch die Version vom");
    await expect(question).not.toContainText("gehen verloren");
  });
});

test("in a narrow window the list and a version are screens of their own", async ({ page }) => {
  test.setTimeout(120_000);
  await withVersions(page, async ({ editor }) => {
    await page.setViewportSize(DEVICES.iphone);
    await page.goto(`${editor}?tab=settings`);
    await expect(toggle(page)).toBeHidden();
    const open = async () => {
      await page.getByRole("button", { name: "Weitere Aktionen" }).click();
      await page.getByRole("menuitem", { name: "Versionen" }).click();
      await expect(list(page)).toBeVisible();
    };
    await open();
    await expect(page.locator("iframe")).toHaveCount(0);
    await row(page, 3).click();
    await expect(preview(page).getByRole("heading", { name: "Erste Fassung" })).toBeVisible();
    await expect(list(page)).toBeHidden();
    const title = page.getByRole("heading", { name: "Versionen", level: 2 });
    await expect(title).toBeFocused();

    // Back to the list, by the arrow or the browser; from there to the tab it began with.
    await page.getByRole("button", { name: "Zurück zur Liste" }).click();
    await expect(list(page)).toBeVisible();
    await row(page, 2).click();
    await expect(preview(page).getByRole("heading", { name: "Zweite Fassung" })).toBeVisible();
    await page.goBack();
    await expect(list(page)).toBeVisible();
    await page.getByRole("button", { name: "Versionen schließen" }).click();
    await expect(page).toHaveURL(`${editor}?tab=settings`);
    await expect(page.getByRole("tab", { name: "Einstellungen" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // The draft in the list is the editor.
    await open();
    await row(page, 0).click();
    await expect(page.getByText("Metadaten")).toBeVisible();

    await page.goto(`${editor}?versions`);
    await onEveryDevice(page, "dashboard-versions", "Mitte", {
      settled: async () => {
        await expect(row(page, 3)).toBeVisible();
        // Beside the list, where there is room for it.
        if (page.viewportSize()!.width < 1150) return;
        await expect(preview(page).getByRole("heading", { name: "Zweite Fassung" })).toBeVisible();
      },
    });
    await row(page, 3).click();
    const shown = async () => {
      await expect(strip(page)).toContainText("Version vom");
      await expect(preview(page).getByRole("heading", { name: "Erste Fassung" })).toBeVisible();
    };
    await onEveryDevice(page, "dashboard-version", "Mitte", { settled: shown });
    await strip(page).getByRole("button", { name: "Als Entwurf wiederherstellen" }).click();
    await onEveryDevice(page, "dashboard-version-restore", "Version wiederherstellen?", {
      reload: false,
      settled: () => expect(page.getByRole("dialog")).toHaveCSS("opacity", "1"),
    });
  });
});

test("no versions yet, one that is gone, and no network", async ({ page }) => {
  await withVersions(page, async ({ editor }) => {
    // An id from an old link: said in the strip, with the way back.
    await page.goto(`${editor}?versions=64b7f0c2a1b2c3d4e5f60718`);
    await expect(strip(page)).toContainText("Diese Version gibt es nicht mehr.");
    await expect(
      strip(page).getByRole("button", { name: "Als Entwurf wiederherstellen" }),
    ).toHaveCount(0);
    await expect(list(page).getByRole("button")).toHaveCount(4);
    await page.context().setOffline(true);
    await row(page, 3).click();
    await expect(strip(page)).toContainText("Keine Verbindung");
    await page.context().setOffline(false);
    await expect(preview(page).getByRole("heading", { name: "Erste Fassung" })).toBeVisible();

    // A click in the draft's preview leads out of the versions, into the block's form.
    await row(page, 0).click();
    await preview(page).getByRole("heading", { name: "Zweite Fassung" }).click();
    await expect(block(page, "Überschrift, Block 1")).toBeFocused();
    await expect(list(page)).toBeHidden();

    // A page that was never published.
    const { pathname } = new URL(editor);
    const [, , collectionId] = pathname.split("/");
    const fresh = await api(page, "post", `/collections/${collectionId}/pages`, {
      title: both("Neu"),
    });
    await page.goto(`${DASHBOARD_URL}/collections/${collectionId}/pages/${fresh.id}?versions`);
    await expect(page.getByText("Noch keine Version")).toBeVisible();
    await page.getByRole("button", { name: "Versionen schließen" }).click();
    await expect(page.getByText("Noch keine Blocks")).toBeVisible();
  });
});
