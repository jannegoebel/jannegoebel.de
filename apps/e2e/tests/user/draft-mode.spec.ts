import { expect, type Page, test } from "@playwright/test";
import { onEveryDevice } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL, WEBSITE_URL } from "../../src/environment.ts";

// The draft mode of the website: a link from the dashboard shows the drafts in this browser for
// an hour, with a strip that says so, and nowhere else. In the user project, because a visible
// collection changes every page's navigation.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (de: string, en = de) => ({ de, en });

async function api(page: Page, method: "post" | "put" | "patch", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

const text = (id: string, de: string, en: string) => ({
  id,
  type: "markdown",
  source: both(de, en),
});

test("draft mode: drafts only with the cookie, the strip ends it, an old token shows what is published", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const stamp = Date.now().toString(36);
  const collection = await api(page, "post", "/collections", {
    type: "multiton",
    label: both(`Entwürfe ${stamp}`, `Drafts ${stamp}`),
    slug: both(`entwuerfe-${stamp}`, `drafts-${stamp}`),
  });
  try {
    await api(page, "patch", `/collections/${collection.id}`, { visible: true });

    // One subpage published, then changed; one that never was.
    const shown = await api(page, "post", `/collections/${collection.id}/pages`, {
      title: both("Gezeigt", "Shown"),
    });
    const content = (de: string, en: string) => ({
      ...shown.draft,
      blocks: [text("text", de, en)],
    });
    const { revision } = await api(page, "put", `/pages/${shown.id}/draft`, {
      revision: shown.revision,
      content: content("Veröffentlichter Text.", "Published text."),
    });
    await api(page, "post", `/pages/${shown.id}/publish`, { revision });
    const published = (await (await page.request.get(`${API}/pages/${shown.id}`)).json()).data;
    await api(page, "put", `/pages/${shown.id}/draft`, {
      revision: published.revision,
      content: content("Entwurfstext.", "Draft text."),
    });
    await api(page, "post", `/collections/${collection.id}/pages`, {
      title: both("Neu", "New"),
    });

    const path = `/entwuerfe-${stamp}/gezeigt`;
    const address = `${WEBSITE_URL}${path}`;
    await expect(async () => {
      await page.goto(address);
      await expect(page.getByText("Veröffentlichter Text.")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });

    // The dashboard's link: the token goes into a cookie, the address bar keeps only the path.
    const { url } = await api(page, "post", "/preview-tokens", { path });
    expect(url).toMatch(new RegExp(`^${WEBSITE_URL}/preview\\?token=`));
    await page.goto(url);
    await expect(page).toHaveURL(address);
    const banner = page.locator("[data-draft-banner]");
    await expect(banner).toHaveText(/Entwurf · sichtbar bis \d{2}:\d{2}\s*Beenden/);
    await expect(page.getByText("Entwurfstext.")).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    const cookie = (await page.context().cookies(WEBSITE_URL)).find(
      ({ name }) => name === "jg_preview",
    );
    expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax", path: "/" });
    expect(cookie!.expires * 1000 - Date.now()).toBeLessThanOrEqual(60 * 60 * 1000);
    const answer = await page.request.get(address);
    expect(answer.headers()["x-robots-tag"]).toBe("noindex");
    expect(answer.headers()["cache-control"]).toBe("private, no-store");

    // Drafts everywhere in this browser: the new subpage too, in the overview and on its own.
    await page.goto(`${WEBSITE_URL}/entwuerfe-${stamp}`);
    await expect(page.locator("main").getByRole("link", { name: /neu/i }).first()).toBeAttached();
    await page.goto(`${WEBSITE_URL}/entwuerfe-${stamp}/neu`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Neu");
    await expect(banner).toBeVisible();
    await page.goto(address);
    await onEveryDevice(page, "website-draft", "Entwurfstext.");

    // Nowhere else: another browser sees what is published, and the cache kept no draft.
    const other = await browser.newContext();
    const visitor = await other.newPage();
    await visitor.goto(address);
    await expect(visitor.getByText("Veröffentlichter Text.")).toBeVisible();
    await expect(visitor.locator("[data-draft-banner]")).toHaveCount(0);
    const missing = await visitor.goto(`${WEBSITE_URL}/entwuerfe-${stamp}/neu`);
    expect(missing?.status()).toBe(404);

    // An expired or unknown token shows what is published and goes.
    await other.addCookies([{ name: "jg_preview", value: "abgelaufen", url: WEBSITE_URL }]);
    await visitor.goto(address);
    await expect(visitor.getByText("Veröffentlichter Text.")).toBeVisible();
    await expect(visitor.locator("[data-draft-banner]")).toHaveCount(0);
    expect((await other.cookies(WEBSITE_URL)).map(({ name }) => name)).not.toContain("jg_preview");
    // The door leads only to this website.
    await visitor.goto(`${WEBSITE_URL}/preview?token=x&path=//example.com`);
    await expect(visitor).toHaveURL(`${WEBSITE_URL}/`);
    await other.close();

    // "Beenden" drops the cookie and shows the same page as published.
    await page.goto(address);
    await banner.getByRole("link", { name: "Beenden" }).click();
    await expect(page).toHaveURL(address);
    await expect(page.getByText("Veröffentlichter Text.")).toBeVisible();
    await expect(banner).toHaveCount(0);
    expect((await page.context().cookies(WEBSITE_URL)).map(({ name }) => name)).not.toContain(
      "jg_preview",
    );
    // A page that is only a draft is a 404 then.
    const gone = await page.goto(`${WEBSITE_URL}/entwuerfe-${stamp}/neu`);
    expect(gone?.status()).toBe(404);
  } finally {
    const pages = await page.request.get(`${API}/collections/${collection.id}/pages`);
    for (const { id } of pages.ok() ? (await pages.json()).data : []) {
      await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
    }
    await page.request.delete(`${API}/collections/${collection.id}`, { headers: HEADERS });
  }
});
