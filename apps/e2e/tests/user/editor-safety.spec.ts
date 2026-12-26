import { expect, type Page, type Route, test } from "@playwright/test";
import { addBlock, block, blockAction, openBlock } from "../../src/blocks.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { notSaved, save, saveStatus } from "../../src/editor.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";

// What must not cost anyone their text in the page editor: a second tab, an answer that got lost,
// an API or a file that is not there for a moment, and undo after the draft was replaced.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (text: string) => ({ de: text, en: text });
const heading = (id: string, text: string) => ({ id, type: "heading", text: both(text), level: 2 });
const TEXT = { id: "text", type: "markdown", source: both("Ein Absatz.") };
const BLOCKS = [heading("one", "Eins"), heading("two", "Zwei"), TEXT];

async function api(page: Page, method: "get" | "post" | "put", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

type Published = {
  editor: string;
  id: string;
  /** The page as the API has it. */
  now: () => Promise<{
    state: string;
    revision: number;
    draft: { meta: { teaser: { de: string } }; blocks: { id: string }[] };
  }>;
};

/** Runs with a published subpage, and deletes its collection at the end. */
async function withPublished(
  page: Page,
  run: (published: Published) => Promise<void>,
  blocks: object[] = BLOCKS,
) {
  const stamp = Date.now().toString(36);
  const collection = await api(page, "post", "/collections", {
    type: "multiton",
    label: both(`Sicher ${stamp}`),
    slug: both(`sicher-${stamp}`),
  });
  try {
    const subpage = await api(page, "post", `/collections/${collection.id}/pages`, {
      title: both("Personal v2"),
    });
    const { revision } = await api(page, "put", `/pages/${subpage.id}/draft`, {
      revision: subpage.revision,
      content: {
        ...subpage.draft,
        meta: { ...subpage.draft.meta, teaser: both("Veröffentlicht.") },
        blocks,
      },
    });
    await api(page, "post", `/pages/${subpage.id}/publish`, { revision });
    await run({
      editor: `${DASHBOARD_URL}/collections/${collection.id}/pages/${subpage.id}`,
      id: subpage.id,
      now: () => api(page, "get", `/pages/${subpage.id}`),
    });
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.context().setOffline(false);
    const pages = await page.request.get(`${API}/collections/${collection.id}/pages`);
    for (const { id } of pages.ok() ? (await pages.json()).data : []) {
      await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
    }
    await page.request.delete(`${API}/collections/${collection.id}`, { headers: HEADERS });
  }
}

const teaser = (page: Page) => page.getByRole("textbox", { name: "Teaser", exact: true });
const conflict = (page: Page) => page.getByRole("alert").filter({ hasText: "Woanders geändert" });
const state = (page: Page, name: string) => page.getByRole("main").getByText(name, { exact: true });

/** Chooses from the bar's menu and confirms the question. */
async function confirm(page: Page, action: string) {
  await page.getByRole("button", { name: "Weitere Aktionen" }).click();
  await page.getByRole("menuitem", { name: action }).click();
  await page.getByRole("dialog").getByRole("button", { name: action, exact: true }).click();
}

/** The API does what it is asked, once, but its answer never arrives. */
const loseAnswer = (page: Page, url: string) =>
  page.route(
    url,
    async (route: Route) => {
      await route.fetch();
      await route.abort("connectionreset");
    },
    { times: 1 },
  );

test("unpublishing in a tab with an older draft does not overwrite the newer one", async ({
  page,
}) => {
  await withPublished(page, async ({ editor, now }) => {
    await page.goto(`${editor}?tab=settings`);
    await expect(teaser(page)).toHaveValue("Veröffentlicht.");
    const other = await page.context().newPage();
    await other.goto(`${editor}?tab=settings`);
    await teaser(other).fill("Aus dem zweiten Tab.");
    await save(other);
    await other.close();

    await confirm(page, "Veröffentlichung zurücknehmen");
    await expect(page.getByText("Nicht mehr auf der Website")).toBeVisible();
    await expect(conflict(page)).toBeVisible();
    await teaser(page).fill("Aus dem ersten Tab.");
    await page.keyboard.press("ControlOrMeta+s");
    await expect(notSaved(page)).toHaveText("Nicht gespeichert · Woanders geändert");
    expect((await now()).draft.meta.teaser.de).toBe("Aus dem zweiten Tab.");
  });
});

test("neither does discarding, nor restoring a version", async ({ page }) => {
  await withPublished(page, async ({ editor, id, now }) => {
    const [version] = await api(page, "get", `/pages/${id}/versions`);
    for (const action of ["Verwerfen", "Als Entwurf wiederherstellen"]) {
      const discarding = action === "Verwerfen";
      await page.goto(`${editor}${discarding ? "?tab=settings" : `?versions=${version.id}`}`);
      await expect(page.getByRole("heading", { level: 1, name: "Personal v2" })).toBeVisible();
      const { revision, draft } = await now();
      const newer = { ...draft, meta: { ...draft.meta, teaser: both(`Neuer: ${action}`) } };
      await api(page, "put", `/pages/${id}/draft`, { revision, content: newer });
      if (discarding) await confirm(page, action);
      else {
        await page.getByRole("button", { name: action }).click();
        await page.getByRole("dialog").getByRole("button", { name: action }).click();
      }
      await expect(notSaved(page)).toHaveText("Nicht gespeichert · Woanders geändert");
      expect((await now()).draft.meta.teaser.de).toBe(`Neuer: ${action}`);
    }
  });
});

test("publishing, unpublishing and discarding whose answer got lost are no conflict", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await withPublished(page, async ({ editor, now }) => {
    await page.goto(`${editor}?tab=settings`);
    const offline = page.getByText("Keine Verbindung zum Server");
    await teaser(page).fill("Zweite Fassung.");
    await save(page);
    await loseAnswer(page, "**/publish");
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    await expect.poll(async () => (await now()).state).toBe("published");
    // The editor finds out by itself.
    await expect(state(page, "Veröffentlicht")).toBeVisible();
    await teaser(page).fill("Dritte Fassung.");
    await save(page);

    // Told that it failed, one keeps what the editor shows.
    await loseAnswer(page, "**/discard");
    await confirm(page, "Verwerfen");
    await expect(offline.first()).toBeVisible();
    await expect.poll(async () => (await now()).draft.meta.teaser.de).toBe("Dritte Fassung.");
    await expect(teaser(page)).toHaveValue("Dritte Fassung.");
    await expect(saveStatus(page)).toHaveText("Gespeichert");

    await loseAnswer(page, "**/unpublish");
    await confirm(page, "Veröffentlichung zurücknehmen");
    await expect(state(page, "Entwurf")).toBeVisible();
    await teaser(page).fill("Vierte Fassung.");
    await save(page);
    await expect(conflict(page)).toBeHidden();
    expect((await now()).draft.meta.teaser.de).toBe("Vierte Fassung.");
  });
});

test("the editor stays open when the API fails for a moment", async ({ page }) => {
  await withPublished(page, async ({ editor, id, now }) => {
    await page.goto(`${editor}?tab=settings`);
    await teaser(page).fill("Bleibt stehen.");
    await save(page);
    let refused = 0;
    await page.route(
      (url) => url.pathname.endsWith(`/pages/${id}`),
      (route) => {
        refused++;
        return route.fulfill({ status: 502, body: "Bad Gateway" });
      },
    );
    // Back online the page is asked for again, with two more attempts.
    await page.context().setOffline(true);
    await page.context().setOffline(false);
    await expect.poll(() => refused, { timeout: 15_000 }).toBe(3);
    await page.waitForTimeout(500);
    await expect(teaser(page)).toHaveValue("Bleibt stehen.");
    await teaser(page).fill("Und weiter.");
    await save(page);
    await page.unrouteAll();
    expect((await now()).draft.meta.teaser.de).toBe("Und weiter.");
  });
});

test("without the code of the Markdown editor and the preview the text can still be written", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await withPublished(page, async ({ editor, now }) => {
    await page.route(/\/assets\/(markdown-editor|page-preview)-.*\.js/, (route) => route.abort());
    await page.goto(editor);
    const pane = page.getByRole("region", { name: "Vorschau" });
    await expect(pane).toContainText("Die Vorschau ließ sich nicht laden.");
    const form = await openBlock(page, "Markdown, Block 3");
    const text = form.getByRole("textbox", { name: "Inhalt" });
    await expect(form).toContainText("Der Editor ließ sich nicht laden.");
    await text.fill("Trotzdem geschrieben.");
    await save(page);
    expect((await now()).draft.blocks[2]).toMatchObject({
      source: { de: "Trotzdem geschrieben." },
    });

    const missing = "Der Editor ließ sich nicht laden. Der Text lässt sich trotzdem bearbeiten.";
    await onEveryDevice(page, "dashboard-page-without-code", missing, { reload: false });

    // The files are back.
    await page.unrouteAll();
    await form.getByRole("button", { name: "Erneut versuchen" }).click();
    await expect(form.locator('.cm-content[lang="de"]')).toHaveText("Trotzdem geschrieben.");
    await pane.getByRole("button", { name: "Erneut versuchen" }).click();
    await expect(page.frameLocator("iframe").getByRole("heading", { name: "Eins" })).toBeVisible();
  });
});

test("after discarding, nothing opens by itself and there is nothing left to undo", async ({
  page,
}) => {
  await withPublished(page, async ({ editor }) => {
    await page.goto(editor);
    await openBlock(page, "Überschrift, Block 1");
    await addBlock(page, "Trenner/Abstand");
    await expect(block(page, "Trenner/Abstand, Block 2")).toBeVisible();
    await blockAction(page, "Markdown, Block 4", "Löschen");
    const undo = page.getByRole("button", { name: "Rückgängig" });
    await expect(undo).toBeVisible();
    await confirm(page, "Verwerfen");
    await expect(page.getByText("Entwurf verworfen")).toBeVisible();
    await expect(block(page, "Markdown, Block 3")).toBeVisible();
    // At once, not only when its time is up.
    await expect(undo).toHaveCount(0, { timeout: 1_000 });
    await expect(page.locator('[aria-expanded="true"][aria-describedby$="-summary"]')).toHaveCount(
      0,
    );
  });
});

test("too many blocks are said where the blocks are", async ({ page }) => {
  test.setTimeout(90_000);
  const many = Array.from({ length: 100 }, (_, index) => heading(`n${index}`, `Nr. ${index + 1}`));
  await withPublished(
    page,
    async ({ editor }) => {
      await page.goto(editor);
      await blockAction(page, "Überschrift, Block 1", "Löschen");
      await addBlock(page, "Trenner/Abstand");
      await page.getByRole("button", { name: "Rückgängig" }).click();
      await expect(notSaved(page)).toBeVisible();
      await page.getByRole("tab", { name: "Einstellungen" }).click();
      await notSaved(page).click();
      const why = page.getByRole("dialog", { name: "Ein Feld passt noch nicht" });
      await expect(why).toContainText("Inhalt: Höchstens 100 Blocks.");
      await why.getByRole("button", { name: "Zum Feld" }).click();
      const problem = page.getByText("Höchstens 100 Blocks.", { exact: true });
      await expect(problem).toBeVisible();
      await expect(page.locator("#page-blocks")).toBeFocused();
      await onEveryDevice(page, "dashboard-blocks-too-many", "Höchstens 100 Blocks.", {
        reload: false,
      });
      await blockAction(page, "Überschrift, Block 2", "Löschen");
      await expect(saveStatus(page)).toHaveText("Gespeichert");
      await expect(problem).toBeHidden();
    },
    many,
  );
});
