import { expect, type APIRequestContext, test } from "@playwright/test";
import { onEveryDevice } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL, WEBSITE_URL } from "../../src/environment.ts";

// The website's navigation comes from the dashboard's settings, and a change empties the
// website's cache. Here in the user project, alone: it changes what every page shows.

type Entry = { kind: "module"; key: string; visible: boolean };

const NAVIGATION = `${API_URL}/internal/v1/navigation`;

async function entries(request: APIRequestContext): Promise<Entry[]> {
  return (await (await request.get(NAVIGATION)).json()).data.entries;
}

async function save(request: APIRequestContext, list: Entry[]) {
  const response = await request.put(NAVIGATION, {
    headers: { origin: DASHBOARD_URL },
    data: { entries: list.map(({ kind, key, visible }) => ({ kind, key, visible })) },
  });
  expect(response.status()).toBe(200);
}

test("the website shows the visible entries in the dashboard's order", async ({ page }) => {
  const before = await entries(page.request);
  try {
    const [jannegram, resume] = before;
    await save(page.request, [resume!, { ...jannegram!, visible: false }]);

    // The website keeps its answers for a minute; the change arrives with the worker's purge,
    // two seconds after the last change.
    const navigation = page.getByRole("navigation", { name: "Hauptnavigation" });
    await expect(async () => {
      await page.goto(WEBSITE_URL);
      await expect(navigation.getByRole("link")).toHaveText(["Lebenslauf", "Home"], {
        timeout: 1_000,
      });
    }).toPass({ timeout: 20_000 });
    await expect(navigation.getByRole("link", { name: "Home" })).toHaveAttribute(
      "aria-current",
      "page",
    );

    await page.goto(`${WEBSITE_URL}/en`);
    await expect(
      page.getByRole("navigation", { name: "Main navigation" }).getByRole("link"),
    ).toHaveText(["Resume", "Home"]);
    // Contact is always in the footer. The legal texts were never published, so there is no link
    // that would lead nowhere.
    const footer = page.locator("footer [data-entry]");
    await expect(footer).toHaveText(["Contact"]);
    await expect(footer).toHaveAttribute("href", "/en/contact");
    await onEveryDevice(page, "website-navigation", "Contact");
  } finally {
    await save(page.request, before);
  }
});
