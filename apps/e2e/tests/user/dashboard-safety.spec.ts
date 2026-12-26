import { expect, type Page, test } from "@playwright/test";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";

// Outside the page editor, too, an API or a file that is not there for a moment must not cost
// anyone what they typed, nor open a form with what was stored before.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (text: string) => ({ de: text, en: text });

async function api(page: Page, method: "patch" | "post" | "put", path: string, data: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

/** Runs with an empty multiton, and deletes it at the end. */
async function withCollection(
  page: Page,
  run: (collection: { id: string; label: string }) => Promise<void>,
) {
  const stamp = Date.now().toString(36);
  const label = `Bestand ${stamp}`;
  const { id } = await api(page, "post", "/collections", {
    type: "multiton",
    label: both(label),
    slug: both(`bestand-${stamp}`),
  });
  try {
    await run({ id, label });
  } finally {
    await page.unrouteAll({ behavior: "ignoreErrors" });
    await page.context().setOffline(false);
    await page.request.delete(`${API}/collections/${id}`, { headers: HEADERS });
  }
}

/** From now on the API does not answer reads of `path`; tells how often it was asked. */
async function failReads(page: Page, path: string) {
  let refused = 0;
  await page.route(`${API}${path}`, (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    refused++;
    return route.fulfill({ status: 502, body: "Bad Gateway" });
  });
  return () => refused;
}

/** What is on the screen is asked for again once the network is back. */
async function reconnect(page: Page) {
  await page.context().setOffline(true);
  await page.context().setOffline(false);
}

const labelField = (page: Page) => page.getByRole("textbox", { name: "Label", exact: true });

test("a template does not open as it was before a change elsewhere", async ({ page }) => {
  await withCollection(page, async ({ id }) => {
    const template = await api(page, "post", `/collections/${id}/templates`, {
      name: "Alter Stand",
      blocks: [],
    });
    await page.goto(`${DASHBOARD_URL}/collections/${id}/settings?tab=templates`);
    const row = page.getByRole("link", { name: /^Alter Stand/ });
    await expect(row).toBeVisible();
    await api(page, "put", `/templates/${template.id}`, { name: "Neuer Stand", blocks: [] });

    const refused = await failReads(page, `/collections/${id}/templates`);
    await row.click();
    await expect.poll(refused, { timeout: 15_000 }).toBe(3);
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(0);

    await page.unrouteAll();
    await reconnect(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Neuer Stand");
  });
});

test("neither do a collection's settings, and once open they stay", async ({ page }) => {
  await withCollection(page, async ({ id, label }) => {
    await page.goto(`${DASHBOARD_URL}/collections/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(label);
    await api(page, "patch", `/collections/${id}`, { label: both(`${label} neu`) });

    const refused = await failReads(page, `/collections/${id}`);
    await page.getByRole("main").getByRole("link", { name: "Einstellungen" }).click();
    await expect.poll(refused, { timeout: 15_000 }).toBe(3);
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(labelField(page)).toHaveCount(0);

    await page.unrouteAll();
    await reconnect(page);
    await expect(labelField(page)).toHaveValue(`${label} neu`);

    // A later answer that fails says so, above what is typed.
    await labelField(page).fill("Noch nicht gespeichert");
    const again = await failReads(page, `/collections/${id}`);
    await reconnect(page);
    await expect.poll(again, { timeout: 15_000 }).toBe(3);
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    await expect(labelField(page)).toHaveValue("Noch nicht gespeichert");
  });
});

test("without the code of its dialog, creating a collection leaves the page as it is", async ({
  page,
}) => {
  await withCollection(page, async ({ id }) => {
    await page.goto(`${DASHBOARD_URL}/collections/${id}/settings`);
    await labelField(page).fill("Noch nicht gespeichert");
    await page.route(/\/assets\/create-collection-dialog-.*\.js/, (route) => route.abort());
    const create = page
      .getByRole("complementary")
      .getByRole("button", { name: "Collection anlegen" });
    const failed = page.getByRole("listitem").filter({ hasText: "ließ sich nicht öffnen" });
    // As often as it is tried, it is said once.
    for (let attempt = 0; attempt < 2; attempt++) {
      await create.click();
      await expect(failed).toHaveCount(1);
      await expect(labelField(page)).toHaveValue("Noch nicht gespeichert");
    }

    // The file is back.
    await page.unrouteAll();
    await failed.getByRole("button", { name: "Erneut versuchen" }).click();
    const dialog = page.getByRole("dialog", { name: "Collection anlegen" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Abbrechen" }).click();
    await expect(labelField(page)).toHaveValue("Noch nicht gespeichert");
  });
});
