import { expect, type Page } from "@playwright/test";
import { expectNoHorizontalOverflow } from "./overflow.ts";
import { saveScreenshot } from "./screenshot.ts";

/** The reference devices of docs/app.md, by project name. */
export const DEVICES = {
  iphone: { width: 402, height: 874 },
  ipad: { width: 820, height: 1180 },
  macbook: { width: 1470, height: 956 },
  "4k": { width: 3840, height: 2160 },
};

/**
 * For pages a test can reach only once, e.g. the setup: shows the current page on every device in
 * both themes, checks for overflow and saves a screenshot of each. `ready` is a text the page shows
 * once it has its content. The page is reloaded for each; a page that would not survive that, such
 * as a step kept in memory, passes `reload: false` and follows the theme as it changes. `settled`
 * waits for what `ready` cannot tell, such as a frame with images.
 */
export async function onEveryDevice(
  page: Page,
  name: string,
  ready: string,
  { reload = true, settled }: { reload?: boolean; settled?: () => Promise<void> } = {},
): Promise<void> {
  const before = page.viewportSize();
  // Without a reload the theme changes in place, and colours would be caught halfway.
  if (!reload)
    await page.addStyleTag({ content: "*, *::before, *::after { transition: none !important; }" });
  for (const [device, size] of Object.entries(DEVICES)) {
    for (const theme of ["light", "dark"] as const) {
      await page.setViewportSize(size);
      await page.emulateMedia({ colorScheme: theme });
      if (reload) await page.reload();
      const html = page.locator("html");
      if (theme === "dark") await expect(html).toContainClass("dark");
      else await expect(html).not.toContainClass("dark");
      await expect(page.getByText(ready, { exact: true }).first()).toBeVisible();
      await settled?.();
      await expectNoHorizontalOverflow(page);
      await saveScreenshot(page, `${name}-${device}-${theme}`);
    }
  }
  if (before) await page.setViewportSize(before);
  await page.emulateMedia({ colorScheme: null });
}
