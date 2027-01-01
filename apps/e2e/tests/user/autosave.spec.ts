import { expect, type Page, test } from "@playwright/test";
import { block, openBlock } from "../../src/blocks.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { autosaved, notSaved, save, saveStatus } from "../../src/editor.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";

// The editor saves by itself; the timing is tested in apps/dashboard/test/autosave.test.ts. Here:
// that nothing gets lost on the way between the fields, the API and the browser's own copy.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (text: string) => ({ de: text, en: text });
const BLOCKS = [
  { id: "text", type: "heading", text: both("Architektur"), level: 2 },
  {
    id: "link",
    type: "link-button",
    label: both("Zur Live-Version"),
    url: "https://example.com/",
    style: "plain",
  },
];

async function api(page: Page, method: "post" | "put", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

type Editor = {
  pageId: string;
  list: string;
  /** The draft as the API has it. */
  draft: () => Promise<{ meta: { teaser: { de: string } }; blocks: Record<string, unknown>[] }>;
};

/** Runs with a subpage in the editor, and deletes its collection at the end. */
async function withEditor(page: Page, run: (editor: Editor) => Promise<void>) {
  const stamp = Date.now().toString(36);
  const collection = await api(page, "post", "/collections", {
    type: "multiton",
    label: both(`Autosave ${stamp}`),
    slug: both(`autosave-${stamp}`),
  });
  try {
    const subpage = await api(page, "post", `/collections/${collection.id}/pages`, {
      title: both("Personal v2"),
    });
    await api(page, "put", `/pages/${subpage.id}/draft`, {
      revision: subpage.revision,
      content: { ...subpage.draft, blocks: BLOCKS },
    });
    const list = `${DASHBOARD_URL}/collections/${collection.id}`;
    // Through the list: its code is loaded then, also for leaving without network.
    await page.goto(list);
    await page.getByRole("link", { name: "Personal v2", exact: true }).click();
    await expect(block(page, "Überschrift, Block 1")).toBeVisible();
    await run({
      pageId: subpage.id,
      list,
      draft: async () =>
        (await (await page.request.get(`${API}/pages/${subpage.id}`)).json()).data.draft,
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

const field = (page: Page, name: string) => page.getByRole("textbox", { name, exact: true });
const settings = (page: Page) => page.getByRole("tab", { name: "Einstellungen" }).click();
const offer = (page: Page) =>
  page.getByRole("alert").filter({ hasText: "Ungespeicherte Änderungen ·" });

test("what is typed is saved by itself and stays as it was typed", async ({ page }) => {
  await withEditor(page, async ({ draft }) => {
    await settings(page);
    const teaser = field(page, "Teaser");
    const first = autosaved(page);
    await teaser.pressSequentially("Meine ");
    await first;
    await expect(saveStatus(page)).toHaveText("Gespeichert");
    expect((await draft()).meta.teaser.de).toBe("Meine");
    // The API trimmed it; on the screen the space is still there for the next word.
    await expect(teaser).toHaveValue("Meine ");
    const second = autosaved(page);
    await page.keyboard.type("Website");
    await second;
    await expect.poll(async () => (await draft()).meta.teaser.de).toBe("Meine Website");
    await page.reload();
    await expect(teaser).toHaveValue("Meine Website");
    await expect(offer(page)).toBeHidden();
  });
});

test("leaving saves first and asks nothing", async ({ page }) => {
  await withEditor(page, async ({ list, draft }) => {
    await settings(page);
    await field(page, "Teaser").fill("Gerade noch getippt.");
    await page.getByRole("link", { name: /^Zurück zu/ }).click();
    await expect(page).toHaveURL(list);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect((await draft()).meta.teaser.de).toBe("Gerade noch getippt.");
    await page.goBack();
    await expect(field(page, "Teaser")).toHaveValue("Gerade noch getippt.");
    await expect(offer(page)).toBeHidden();
  });
});

test("half an address keeps the page from being saved, until it fits", async ({ page }) => {
  await withEditor(page, async ({ draft }) => {
    const link = await openBlock(page, "Link-Button, Block 2");
    const url = link.getByRole("textbox", { name: "URL" });
    await url.fill("https://janne");
    await expect(notSaved(page)).toHaveText("Nicht gespeichert · 1 Feld ungültig");
    await expect(link).toContainText("Die Adresse ist unvollständig.");
    // It does not lead anywhere by itself, only when asked.
    await expect(url).toBeFocused();
    await settings(page);
    await notSaved(page).click();
    const why = page.getByRole("dialog", { name: "Ein Feld passt noch nicht" });
    await expect(why).toContainText("Block 2 · Link-Button: Die Adresse ist unvollständig.");
    await why.getByRole("button", { name: "Zum Feld" }).click();
    await expect(url).toBeFocused();
    expect((await draft()).blocks[1]!.url).toBe("https://example.com/");

    // Publishing has to save first, so it says the same.
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    await expect(why).toBeVisible();
    const title = "Ein Feld passt noch nicht";
    await onEveryDevice(page, "dashboard-save-invalid", title, { reload: false });
    await page.keyboard.press("Escape");

    await url.fill("https://janne.example");
    await expect(saveStatus(page)).toHaveText("Gespeichert");
    await expect(link).not.toContainText("Die Adresse ist unvollständig.");
    expect((await draft()).blocks[1]!.url).toBe("https://janne.example");
  });
});

test("without network everything waits in the browser and is saved when it is back", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await withEditor(page, async ({ draft, list, pageId }) => {
    await settings(page);
    await page.context().setOffline(true);
    await field(page, "Teaser").fill("Im Zug geschrieben.");
    await expect(notSaved(page)).toHaveText("Nicht gespeichert · Kein Netz");
    await notSaved(page).click();
    const why = page.getByRole("dialog", { name: "Keine Verbindung" });
    await expect(why).toContainText(/Nächster Versuch in \d+ s\./);
    await onEveryDevice(page, "dashboard-save-offline", "Keine Verbindung", { reload: false });
    await page.keyboard.press("Escape");

    // Back: saved at once, without waiting for the next attempt.
    await page.context().setOffline(false);
    await expect(saveStatus(page)).toHaveText("Gespeichert", { timeout: 3_000 });
    expect((await draft()).meta.teaser.de).toBe("Im Zug geschrieben.");

    // Leaving without network asks; the next visit offers what was not saved.
    await page.context().setOffline(true);
    await field(page, "Teaser").fill("Im Tunnel geschrieben.");
    await page.getByRole("link", { name: /^Zurück zu/ }).click();
    const leave = page.getByRole("dialog", { name: "Seite verlassen?" });
    await leave.getByRole("button", { name: "Abbrechen" }).click();
    await expect(field(page, "Teaser")).toHaveValue("Im Tunnel geschrieben.");
    await page.getByRole("link", { name: /^Zurück zu/ }).click();
    await leave.getByRole("button", { name: "Verlassen" }).click();
    await expect(page).toHaveURL(list);
    await page.context().setOffline(false);
    await page.goto(`${list}/pages/${pageId}?tab=settings`);
    await expect(offer(page)).toContainText("Dieser Browser hat einen Stand");
    await onEveryDevice(page, "dashboard-save-backup", "Personal v2");
    await expect(field(page, "Teaser")).toHaveValue("Im Zug geschrieben.");

    // Something else typed and saved first: the offer is still there, also after a reload.
    await field(page, "Teaser").fill("Zu Hause geschrieben.");
    await save(page);
    await page.reload();
    await expect(field(page, "Teaser")).toHaveValue("Zu Hause geschrieben.");
    await offer(page).getByRole("button", { name: "Wiederherstellen" }).click();
    await expect(field(page, "Teaser")).toHaveValue("Im Tunnel geschrieben.");
    await expect(saveStatus(page)).toHaveText("Gespeichert");
    await expect(offer(page)).toBeHidden();
    expect((await draft()).meta.teaser.de).toBe("Im Tunnel geschrieben.");
  });
});

test("a save whose answer got lost is no conflict", async ({ page }) => {
  await withEditor(page, async ({ draft }) => {
    await settings(page);
    let lost = 0;
    await page.route("**/draft", async (route) => {
      if (route.request().method() !== "PUT" || lost++ > 0) return route.fallback();
      await route.fetch();
      return route.abort("connectionreset");
    });
    await field(page, "Teaser").fill("Angekommen. ");
    await expect(notSaved(page)).toHaveText("Nicht gespeichert · Kein Netz");
    expect((await draft()).meta.teaser.de).toBe("Angekommen.");
    await field(page, "Teaser").fill("Angekommen und weiter.");
    await notSaved(page).click();
    await page.getByRole("button", { name: "Jetzt versuchen" }).click();
    await expect(saveStatus(page)).toHaveText("Gespeichert");
    expect((await draft()).meta.teaser.de).toBe("Angekommen und weiter.");
  });
});

test("closing the tab right after typing keeps the text", async ({ page }) => {
  await withEditor(page, async ({ draft, list, pageId }) => {
    await settings(page);
    // Nothing reaches the API when the tab closes. Not by holding the request in a route: the
    // browser lets it go when the tab closes, and the draft is saved after all.
    await page.context().setOffline(true);
    page.on("dialog", (dialog) => void dialog.accept());
    await field(page, "Teaser").fill("Noch schnell.");
    await page.close({ runBeforeUnload: true });
    await expect.poll(() => page.isClosed()).toBe(true);
    await page.context().setOffline(false);
    expect((await draft()).meta.teaser.de).toBe("");
    const next = await page.context().newPage();
    await next.goto(`${list}/pages/${pageId}?tab=settings`);
    await offer(next).getByRole("button", { name: "Wiederherstellen" }).click();
    await expect(field(next, "Teaser")).toHaveValue("Noch schnell.");
    await expect(saveStatus(next)).toHaveText("Gespeichert");
    await next.close();
  });
});
