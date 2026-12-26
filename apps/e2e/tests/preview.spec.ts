import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../src/browser-errors.ts";
import { DASHBOARD_URL, WEBSITE_URL } from "../src/environment.ts";
import { expectNoHorizontalOverflow } from "../src/overflow.ts";
import { saveScreenshot } from "../src/screenshot.ts";
import { forEachTheme } from "../src/themes.ts";

// The website's look inside the dashboard, on /dev/preview: a stylesheet of its own, in an iframe.

/** What base.css sets, as the browser computed it. */
const LOOK = (body: HTMLElement) => {
  const { fontFamily, textTransform, backgroundColor, color, lineHeight } = getComputedStyle(body);
  const { colorScheme, fontSize } = getComputedStyle(body.ownerDocument.documentElement);
  const { compatMode } = body.ownerDocument;
  return {
    fontFamily,
    textTransform,
    backgroundColor,
    color,
    lineHeight,
    colorScheme,
    fontSize,
    compatMode,
  };
};

const preview = (page: Page) => page.frameLocator('iframe[title="Preview"]');

forEachTheme((theme) => {
  test(`the preview starts from the website's ground, and leaves the dashboard's (${theme})`, async ({
    page,
  }) => {
    const errors = collectBrowserErrors(page);
    const fonts: string[] = [];
    page.on("request", (request) => {
      if (request.resourceType() === "font") fonts.push(request.url());
    });
    await page.goto(`${DASHBOARD_URL}/dev/preview`);
    await page.evaluate(() => document.fonts.ready);
    const dashboard = await page.locator("body").evaluate(LOOK);
    expect(fonts.join(" "), "the website's font waits for the preview").not.toMatch(/plex/i);

    await page.getByRole("button", { name: "Open the preview" }).click();
    await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Personal v2");
    const look = await preview(page).locator("body").evaluate(LOOK);
    const width = await preview(page)
      .locator("body")
      .evaluate((body) => body.ownerDocument.defaultView!.innerWidth);
    expect(await page.locator("body").evaluate(LOOK)).toEqual(dashboard);
    await expect.poll(() => fonts.join(" ")).toMatch(/plex/i);

    // React renders into it: the other language comes without a reload.
    await page.getByRole("button", { name: "Switch language" }).click();
    await expect(preview(page).getByText("Headless API")).toBeVisible();
    await expect(preview(page).locator("html")).toHaveAttribute("lang", "en");
    await expect(preview(page).locator("[data-block]")).toHaveCount(5);
    await expectNoHorizontalOverflow(page);
    await saveScreenshot(page, `dashboard-dev-preview-${theme}`);
    expect(errors).toEqual([]);

    // The website in a window as wide as the iframe: its font size follows the width.
    await page.setViewportSize({ width, height: page.viewportSize()!.height });
    await page.goto(`${WEBSITE_URL}/`);
    expect(look).toEqual(await page.locator("body").evaluate(LOOK));
  });
});
