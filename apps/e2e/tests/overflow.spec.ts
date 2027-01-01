import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow } from "../src/overflow.ts";

// The check itself: every page test relies on it, so it must find each kind of problem.
const WIDE = `<div style="width: 200vw; height: 20px">wide</div>`;

const PROBLEMS = {
  "a document that is too wide": { html: WIDE, message: "document" },
  "a box that hides its content": {
    html: `<main class="page" style="overflow: hidden">${WIDE}</main>`,
    message: "main.page",
  },
  "a box that only means to scroll down": {
    html: `<main class="page" style="overflow-y: auto">${WIDE}</main>`,
    message: "main.page",
  },
  "an element left of the viewport": {
    html: `<p class="lost" style="position: absolute; left: -80px">text</p>`,
    message: "p.lost",
  },
};

for (const [name, { html, message }] of Object.entries(PROBLEMS)) {
  test(`finds ${name}`, async ({ page }) => {
    await page.setContent(html);
    // Nothing moves here, so there is nothing to wait for: the full time would be lost each time.
    await expect(expectNoHorizontalOverflow(page, { timeout: 2_000 })).rejects.toThrow(message);
  });
}

test("accepts boxes that scroll or cut on purpose", async ({ page }) => {
  await page.setContent(`
    <nav data-scroll-x style="overflow-x: auto">${WIDE}</nav>
    <p style="width: 5ch; overflow: hidden; text-overflow: ellipsis; white-space: nowrap">long text</p>
    <span style="position: absolute; width: 1px; height: 1px; overflow: hidden">for screen readers</span>
  `);
  await expectNoHorizontalOverflow(page);
});
