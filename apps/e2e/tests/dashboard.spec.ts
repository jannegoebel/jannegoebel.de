import { expect, test } from "@playwright/test";
import { DASHBOARD_URL } from "../src/environment.ts";

test("shows MongoDB and Redis as reachable", async ({ page }) => {
  await page.goto(DASHBOARD_URL);
  const status = page.getByTestId("system-status");
  await expect(status.getByText("Erreichbar", { exact: true })).toHaveCount(2);
  await expect(status.getByRole("alert")).toHaveCount(0);
});

test("reports an API that does not answer and recovers", async ({ page }) => {
  await page.route("**/internal/v1/status", (route) => route.abort());
  await page.goto(DASHBOARD_URL);
  const status = page.getByTestId("system-status");
  // Shown only after the retries of a failed query.
  await expect(status.getByRole("alert")).toContainText("Keine Verbindung", { timeout: 10_000 });

  await page.unroute("**/internal/v1/status");
  await status.getByRole("button", { name: "Erneut laden" }).click();
  await expect(status.getByText("Erreichbar", { exact: true })).toHaveCount(2);
});

test("keeps the chosen language and theme", async ({ page }) => {
  await page.goto(DASHBOARD_URL);
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Dark" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Overview");
  await expect(page.locator("html")).toContainClass("dark");
});

test("navigates with the sidebar from 1150px, with the bottom bar below", async ({ page }) => {
  await page.goto(DASHBOARD_URL);
  const wide = page.viewportSize()!.width >= 1150;
  await expect(page.getByRole("complementary", { name: "Navigation" })).toBeVisible({
    visible: wide,
  });
  await expect(page.getByRole("navigation", { name: "Navigation" })).toBeVisible({
    visible: !wide,
  });
});
