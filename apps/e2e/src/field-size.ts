import { expect, type Page } from "@playwright/test";

/** Below `md` the dashboard is used by touch, there iOS zooms into every field below 16px. */
const TOUCH_BELOW = 1150;

/** Expects text fields that iOS does not zoom into. */
export async function expectNoZoomingFields(page: Page) {
  const zooming = await page.evaluate((touchBelow) => {
    if (window.innerWidth >= touchBelow) return [];
    const fields = document.querySelectorAll<HTMLElement>(
      "input:not([type=checkbox], [type=radio], [type=file], [type=hidden]), textarea",
    );
    return [...fields]
      .filter((field) => field.checkVisibility() && field.getAttribute("aria-hidden") !== "true")
      .map((field) => ({ field, size: Number.parseFloat(getComputedStyle(field).fontSize) }))
      .filter(({ size }) => size < 16)
      .map(({ field, size }) => `${field.id || field.tagName}: ${size}px`);
  }, TOUCH_BELOW);
  expect(zooming).toEqual([]);
}
