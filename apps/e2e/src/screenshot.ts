import { test, type Page } from "@playwright/test";
import { join } from "node:path";

/**
 * Saves the whole page as `test-results/screenshots/<device>/<name>.png` and adds it to the
 * report. The folder is emptied on every run; nothing is compared, people look at the pictures.
 */
export async function saveScreenshot(page: Page, name: string): Promise<void> {
  const { project, config } = test.info();
  // The shells scroll only their content: grow the viewport until all of it shows.
  const hidden = await page
    .locator("main")
    .evaluate((main) => Math.max(0, main.scrollHeight - main.clientHeight));
  const { width, height } = page.viewportSize()!;
  if (hidden > 0) await page.setViewportSize({ width, height: height + hidden });
  // Fixed elements, such as a dialog, settle a frame after the resize.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => done(null))));

  const path = join(config.rootDir, "../test-results/screenshots", project.name, `${name}.png`);
  await page.screenshot({ path });
  await test.info().attach(name, { path, contentType: "image/png" });
  if (hidden > 0) await page.setViewportSize({ width, height });
}
