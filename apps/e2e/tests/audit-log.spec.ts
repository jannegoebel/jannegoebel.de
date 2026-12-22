import { expect, type Page, test } from "@playwright/test";
import { API_URL, DASHBOARD_URL } from "../src/environment.ts";

const isWide = (page: Page) => page.viewportSize()!.width >= 1150;

/** The entries as shown: rows of the table from 1150px, items of the list below. */
const entries = (page: Page) =>
  isWide(page)
    ? page
        .getByRole("main")
        .getByRole("row")
        .filter({ has: page.getByRole("cell") })
    : page.getByRole("main").getByRole("listitem");

test("is reached from the sidebar from 1150px, below from the account page", async ({ page }) => {
  await page.goto(`${DASHBOARD_URL}/account`);
  if (isWide(page)) {
    await page.getByRole("complementary").getByRole("link", { name: "Audit-Log" }).click();
  } else {
    await page.getByRole("main").getByRole("link", { name: "Audit-Log" }).click();
    // The bottom bar has no entry of its own for it; it stays on the account.
    await expect(
      page.getByRole("navigation", { name: "Navigation" }).getByRole("link", { name: "Konto" }),
    ).toHaveAttribute("aria-current", "page");
  }
  await expect(page).toHaveURL(`${DASHBOARD_URL}/audit-log`);
  await expect(page.getByRole("heading", { name: "Audit-Log" })).toBeVisible();
  await expect(entries(page).first()).toBeVisible();
});

test("filters by event and outcome, in the address", async ({ page }) => {
  await page.goto(`${DASHBOARD_URL}/audit-log`);
  await page.getByRole("combobox", { name: "Ereignis" }).click();
  await page.getByRole("option", { name: "Eingerichtet" }).click();
  await expect(page).toHaveURL(`${DASHBOARD_URL}/audit-log?type=setup.completed`);
  // There is one setup, and it worked.
  await expect(entries(page)).toHaveCount(1);
  await expect(entries(page)).toContainText(["Eingerichtet"]);

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Ereignis" })).toContainText("Eingerichtet");
  await page.getByRole("combobox", { name: "Ergebnis" }).click();
  await page.getByRole("option", { name: "Fehler" }).click();
  await expect(page).toHaveURL(`${DASHBOARD_URL}/audit-log?type=setup.completed&outcome=failed`);
  await expect(page.getByText("Keine Einträge für diesen Filter.")).toBeVisible();

  await page.getByRole("link", { name: "Filter zurücksetzen" }).click();
  await expect(page).toHaveURL(`${DASHBOARD_URL}/audit-log`);
  await expect(page.getByRole("combobox", { name: "Ergebnis" })).toContainText("Alle");
  await expect(entries(page).first()).toBeVisible();
});

test("loads the next page until there is none", async ({ page }) => {
  // One entry per page, so a few events make several pages.
  await page.route(`${API_URL}/internal/v1/audit-events**`, async (route) => {
    const url = new URL(route.request().url());
    url.searchParams.set("limit", "1");
    await route.continue({ url: url.toString() });
  });
  await page.goto(`${DASHBOARD_URL}/audit-log`);
  await expect(entries(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Mehr laden" }).click();
  await expect(entries(page)).toHaveCount(2);

  // The first event is the setup; there is nothing before it.
  await page.goto(`${DASHBOARD_URL}/audit-log?type=setup.completed`);
  await expect(entries(page)).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Mehr laden" })).toBeHidden();
});
