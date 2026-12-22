import { expect, type Locator, test } from "@playwright/test";
import { PHOTO_WIDTHS, setDevImage } from "../src/dev-image.ts";
import { WEBSITE_URL } from "../src/environment.ts";
import { expectNoHorizontalOverflow } from "../src/overflow.ts";

// Image from @jg/blocks on the website's /dev/image, in the three widths of the image block. Every
// device sets the same photo; whichever is shown, its sizes are the same.
test.beforeEach(async ({ request }) => {
  await setDevImage(request);
});

const widthOf = (url: string) => Number(/\/(\d+)-[0-9a-f]{32}\.webp$/.exec(url)?.[1]);

/** The smallest variant at least as wide as the box, or the largest there is. */
const ideal = (needed: number) =>
  PHOTO_WIDTHS.find((width) => width >= needed) ?? PHOTO_WIDTHS.at(-1)!;

async function loaded(image: Locator) {
  await image.scrollIntoViewIfNeeded();
  await expect
    .poll(() =>
      image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0),
    )
    .toBe(true);
}

test("each width loads the variant it needs, at most one larger", async ({ page }) => {
  await page.goto(`${WEBSITE_URL}/dev/image`);
  for (const name of ["text", "wide", "full"]) {
    const image = page.locator(`figure[data-width="${name}"] img`);
    await loaded(image);
    const { shown, box, ratio } = await image.evaluate((element: HTMLImageElement) => ({
      shown: element.currentSrc,
      box: element.getBoundingClientRect().width,
      ratio: devicePixelRatio,
    }));
    const needed = Math.ceil(box * ratio);
    const chosen = widthOf(shown);
    const best = ideal(needed);
    const next = PHOTO_WIDTHS[Math.min(PHOTO_WIDTHS.indexOf(best) + 1, PHOTO_WIDTHS.length - 1)]!;
    expect([best, next], `${name}: ${box}px at ${ratio}x took ${chosen}`).toContain(chosen);
  }
  await expectNoHorizontalOverflow(page);
});

test("keeps the image's place while it loads", async ({ page }) => {
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/*.webp", async (route) => {
    await held;
    await route.continue();
  });
  // "load" would wait for the first image, which is held back.
  await page.goto(`${WEBSITE_URL}/dev/image`, { waitUntil: "domcontentloaded" });
  const image = page.locator('figure[data-width="text"] img');
  await expect(image).toBeVisible();
  const before = await image.boundingBox();
  // The photo is 16:9; its box is, before a single byte of it arrived.
  expect(before!.height).toBeCloseTo((before!.width * 900) / 1600, 0);
  const fill = await image.evaluate((element) => getComputedStyle(element).backgroundColor);
  expect(fill).not.toBe("rgba(0, 0, 0, 0)");

  release();
  await loaded(image);
  expect(await image.boundingBox()).toEqual(before);
});

test("only the first image loads at once", async ({ page }) => {
  await page.goto(`${WEBSITE_URL}/dev/image`);
  await expect(page.locator("figure img")).toHaveCount(3);
  expect(
    await page
      .locator("figure img")
      .evaluateAll((images) => images.map((image) => image.getAttribute("loading"))),
  ).toEqual(["eager", "lazy", "lazy"]);
});
