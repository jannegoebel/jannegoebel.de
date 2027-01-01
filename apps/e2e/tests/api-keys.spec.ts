import { expect, type Page, test } from "@playwright/test";
import { API_URL, DASHBOARD_URL } from "../src/environment.ts";
import { expectNoHorizontalOverflow } from "../src/overflow.ts";
import { saveScreenshot } from "../src/screenshot.ts";

const isWide = (page: Page) => page.viewportSize()!.width >= 1150;

/** A key's row: the innermost box with both its texts and its button. */
const rowOf = (page: Page, name: string) =>
  page
    .getByRole("main")
    .locator("div")
    .filter({ has: page.getByRole("button", { name: `„${name}“ widerrufen` }) })
    .filter({ hasText: "angelegt" })
    .last();

/** The key works against the public API, or is refused. */
async function status(page: Page, key: string) {
  const response = await page.request.get(`${API_URL}/public/v1/status`, {
    headers: { "x-api-key": key },
  });
  return response.status();
}

test("is reached from the settings: in the sidebar from 1150px, the bottom bar below", async ({
  page,
}) => {
  await page.goto(`${DASHBOARD_URL}/`);
  if (isWide(page)) {
    await page.getByRole("complementary").getByRole("link", { name: "API-Keys" }).click();
  } else {
    const bar = page.getByRole("navigation", { name: "Navigation" });
    await bar.getByRole("link", { name: "Einstellungen" }).click();
    await expect(page).toHaveURL(`${DASHBOARD_URL}/settings`);
    await page
      .getByRole("main")
      .getByRole("link", { name: /API-Keys/ })
      .click();
    await expect(bar.getByRole("link", { name: "Einstellungen" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  }
  await expect(page).toHaveURL(`${DASHBOARD_URL}/api-keys`);
  await expect(page.getByRole("heading", { name: "API-Keys", level: 1 })).toBeVisible();
  // The e2e API always has the website's key.
  await expect(rowOf(page, "e2e")).toBeVisible();
});

test("a key is shown once, works, and stops working when revoked", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"], {
    origin: DASHBOARD_URL,
  });
  const name = `dashboard-${test.info().project.name}-${Date.now()}`;
  await page.goto(`${DASHBOARD_URL}/api-keys`);

  await page.getByRole("button", { name: "API-Key anlegen" }).click();
  const create = page.getByRole("dialog", { name: "API-Key anlegen" });
  await create.getByRole("button", { name: "Anlegen" }).click();
  await expect(create.getByText("Bitte ausfüllen.")).toBeVisible();
  await create.getByLabel("Name").fill(name);
  await create.getByRole("button", { name: "Anlegen" }).click();

  const shown = page.getByRole("dialog", { name: "API-Key angelegt" });
  const key = (await shown.locator("[data-api-key]").textContent())!;
  expect(key).toMatch(/^jg_[A-Za-z0-9_-]{43}$/);
  await expectNoHorizontalOverflow(page);
  await saveScreenshot(page, "dashboard-api-key-shown");
  await shown.getByRole("button", { name: "Kopieren" }).click();
  await expect(shown.getByRole("button", { name: "Kopiert" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(key);
  await expect(shown.getByRole("button", { name: "Kopieren" })).toBeVisible({ timeout: 10_000 });

  // A click beside it does not lose the key.
  await page.mouse.click(2, 2);
  await expect(shown).toBeVisible();
  await shown.getByRole("button", { name: "Fertig" }).click();
  await expect(shown).toBeHidden();

  const row = rowOf(page, name);
  await expect(row).toContainText(name);
  await expect(row).toContainText(`${key.slice(0, 11)}…`);
  await expect(row).toContainText("noch nie benutzt");
  expect(await status(page, key)).toBe(200);
  await page.reload();
  await expect(row).toContainText(/zuletzt benutzt Heute, \d\d:\d\d/);
  await expect(page.getByRole("main")).not.toContainText(key);

  // The same name twice is refused at the field.
  await page.getByRole("button", { name: "API-Key anlegen" }).click();
  await create.getByLabel("Name").fill(name.toUpperCase());
  await create.getByRole("button", { name: "Anlegen" }).click();
  await expect(create.getByText("Es gibt schon einen API-Key mit diesem Namen.")).toBeVisible();
  await create.getByRole("button", { name: "Abbrechen" }).click();

  await page.getByRole("button", { name: `„${name}“ widerrufen` }).click();
  const revoke = page.getByRole("dialog", { name: `„${name}“ widerrufen?` });
  await expect(revoke).toBeVisible();
  await saveScreenshot(page, "dashboard-api-key-revoke");
  await revoke.getByRole("button", { name: "Widerrufen" }).click();
  await expect(page.getByText("API-Key widerrufen")).toBeVisible();
  await expect(rowOf(page, name)).toHaveCount(0);
  expect(await status(page, key)).toBe(401);
});
