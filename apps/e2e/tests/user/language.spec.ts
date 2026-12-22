import { expect, test } from "@playwright/test";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";
import { saveScreenshot } from "../../src/screenshot.ts";

// Changes the one User, so it runs alone, after the tests that expect German.
test("the language belongs to the account and replaces the browser's", async ({ page }) => {
  await page.goto(DASHBOARD_URL);
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");

  // Another browser with German as its language follows the account.
  const other = await page
    .context()
    .browser()!
    .newContext({
      locale: "de-DE",
      storageState: await page.context().storageState(),
    });
  try {
    const elsewhere = await other.newPage();
    await elsewhere.goto(DASHBOARD_URL);
    await expect(elsewhere.getByRole("heading", { level: 1 })).toHaveText("Overview");
    await expect(elsewhere.getByText("Reachable", { exact: true }).first()).toBeVisible();
    await saveScreenshot(elsewhere, "dashboard-overview-en");
  } finally {
    await other.close();
  }

  await page.getByRole("button", { name: "Deutsch" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Übersicht");
  const me = await page.request.get(`${API_URL}/internal/v1/me`);
  expect((await me.json()).data.language).toBe("de");
});
