import { expect, type Locator, type Page } from "@playwright/test";

// The page editor saves by itself; these wait for it.

/** What the bar says about saving, e.g. "Gespeichert". */
export const saveStatus = (page: Page): Locator => page.locator('[data-slot="save-status"]');

/** The button that says it is not saved, and why. */
export const notSaved = (page: Page): Locator =>
  saveStatus(page).getByRole("button", { name: /^Nicht gespeichert/ });

/** Saves at once with the shortcut. The status shows "Speichert …" before the key is up again. */
export async function save(page: Page): Promise<void> {
  await page.keyboard.press("ControlOrMeta+s");
  await expect(saveStatus(page)).toHaveText("Gespeichert");
}

/** Waits for the next time the editor saves by itself; call it before the change. */
export const autosaved = (page: Page) =>
  page.waitForResponse(
    (response) => response.request().method() === "PUT" && response.url().endsWith("/draft"),
  );
