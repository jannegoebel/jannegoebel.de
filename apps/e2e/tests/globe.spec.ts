import { expect as baseExpect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../src/browser-errors.ts";
import { WEBSITE_URL } from "../src/environment.ts";
import { expectNoHorizontalOverflow } from "../src/overflow.ts";
import { saveScreenshot } from "../src/screenshot.ts";

// Jannegram with its sample places on the website's /dev/globe: neither the API nor a landmark is
// needed, so it runs on every device. Still, so a marker is where the test aims at.
test.use({ contextOptions: { reducedMotion: "reduce" } });
// Drawn without a graphics card, a frame of the largest screen takes a good part of a second.
test.describe.configure({ timeout: 120_000 });
const expect = baseExpect.configure({ timeout: 20_000 });

const GLOBE = `${WEBSITE_URL}/dev/globe`;

/** What the canvas tells about itself (`GlobeStats` in the website's `scene.ts`). */
interface GlobeStats {
  frames: number;
  view: { latitude: number; longitude: number; distance: number };
  losses: number;
}

const canvas = (page: Page) => page.locator("[data-jannegram] canvas");
const stats = (page: Page): Promise<GlobeStats> =>
  canvas(page).evaluate((element) =>
    (element as unknown as { globeStats: () => GlobeStats }).globeStats(),
  );
const place = (page: Page) => page.getByRole("article");
const list = (page: Page) => page.locator("#places");
const toggle = (page: Page) => page.getByRole("button", { name: "Orte" });
const isWide = (page: Page) => page.viewportSize()!.width >= 1024;

async function openGlobe(page: Page, url = GLOBE) {
  await page.goto(url);
  await expect(page.locator("[data-jannegram]")).toHaveAttribute("data-jannegram", "ready");
}

/** A point on the globe, in the middle of its dome. */
async function onGlobe(page: Page) {
  const box = (await canvas(page).boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height * 0.75 };
}

/** Fingers as the browser sees them, so that it also decides whether to scroll. */
async function touch(page: Page, path: { x: number; y: number }[][]) {
  const client = await page.context().newCDPSession(page);
  const send = (
    type: "touchStart" | "touchMove" | "touchEnd",
    points: { x: number; y: number }[],
  ) =>
    client.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((point, id) => ({ ...point, id })),
    });
  await send("touchStart", path[0]!);
  for (const points of path.slice(1)) await send("touchMove", points);
  await send("touchEnd", []);
  await client.detach();
}

/** Drags across the globe, with a finger or the mouse. */
async function dragBy(page: Page, hasTouch: boolean, move: { x: number; y: number }) {
  const { x, y } = await onGlobe(page);
  if (hasTouch)
    return touch(
      page,
      steps(10).map((part) => [{ x: x + move.x * part, y: y + move.y * part }]),
    );
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + move.x, y + move.y, { steps: 10 });
  await page.mouse.up();
}

/** Taps or clicks the marker with this place. */
async function hitMarker(page: Page, hasTouch: boolean, id: string) {
  const marker = page.locator(`.globe-marker[data-places~="${id}"]`);
  const places = (await marker.getAttribute("data-places"))!.split(" ");
  const box = (await marker.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  if (hasTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  return places;
}

/** For what does not depend on the size: these frames would slow down every test beside them. */
const skipOn4k = (page: Page) =>
  test.skip(page.viewportSize()!.width > 2560, "the same as on the MacBook");

const steps = (count: number) => Array.from({ length: count + 1 }, (_, step) => step / count);

test("turns in every direction, and the page never scrolls", async ({ page, hasTouch }) => {
  skipOn4k(page);
  await openGlobe(page);
  const { view } = await stats(page);
  await dragBy(page, hasTouch, { x: 100, y: 0 });
  await expect.poll(async () => (await stats(page)).view.longitude).toBeLessThan(view.longitude);
  await dragBy(page, hasTouch, { x: 0, y: -100 });
  await expect.poll(async () => (await stats(page)).view.latitude).toBeLessThan(view.latitude - 3);
  expect(await page.locator("main").evaluate((main) => main.scrollTop)).toBe(0);
  await expect(place(page)).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

test("comes closer with two fingers, the wheel or the buttons, up to a limit", async ({
  page,
  hasTouch,
}) => {
  skipOn4k(page);
  await openGlobe(page);
  const closer = page.getByRole("button", { name: "Näher heran" });
  const further = page.getByRole("button", { name: "Weiter weg" });
  await expect(further).toHaveAttribute("aria-disabled", "true");
  const { distance } = (await stats(page)).view;
  const { x, y } = await onGlobe(page);
  if (hasTouch)
    await touch(
      page,
      steps(10).map((part) => [
        { x: x - 40 - 30 * part, y },
        { x: x + 40 + 30 * part, y },
      ]),
    );
  else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, -100);
  }
  await expect.poll(async () => (await stats(page)).view.distance).toBeLessThan(distance - 0.1);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
  await expect(further).toHaveAttribute("aria-disabled", "false");

  for (const button of [closer, further]) {
    await expect(async () => {
      if (await button.isEnabled()) await button.click({ timeout: 1_000 });
      await expect(button).toBeDisabled({ timeout: 200 });
    }).toPass();
  }
  await expect.poll(async () => (await stats(page)).view.distance).toBeCloseTo(distance, 5);
});

test("a marker opens its place, and back closes it", async ({ page, hasTouch }) => {
  const errors = collectBrowserErrors(page);
  await openGlobe(page);
  await saveScreenshot(page, "jannegram");
  await hitMarker(page, hasTouch, "paris");
  await expect(place(page).getByRole("heading")).toHaveText("Paris, Eiffel Tower");
  await expect(place(page).getByRole("heading")).toBeFocused();
  await expect(page).toHaveURL(`${GLOBE}?place=paris`);
  await expect(page.locator(".globe-marker[data-chosen]")).toHaveAttribute("data-places", "paris");
  // One image needs no arrows. The place stands in the middle of the dome and hides nothing of it.
  await expect(place(page).getByRole("button")).toHaveCount(0);
  await expect.poll(async () => (await stats(page)).view.latitude).toBeCloseTo(48.86, 1);
  const stage = (await canvas(page).boundingBox())!;
  const popup = (await place(page).boundingBox())!;
  expect(popup.y + popup.height).toBeLessThanOrEqual(stage.y + stage.height / 2 + 1);

  // Another place takes its turn; back closes it, forward opens it again.
  await hitMarker(page, hasTouch, "rome");
  await expect(place(page).getByRole("heading")).toHaveText("Rome, Colosseum");
  // However tall the image, it leaves room for its number inside the popup.
  const box = (await place(page).boundingBox())!;
  const number = (await place(page).getByText("1 / 8", { exact: true }).boundingBox())!;
  expect(number.y + number.height).toBeLessThanOrEqual(box.y + box.height);
  const image = (await place(page).getByRole("img").boundingBox())!;
  expect(image.y + image.height).toBeLessThanOrEqual(number.y);
  await saveScreenshot(page, "jannegram-place");
  await expectNoHorizontalOverflow(page);
  await page.goBack();
  await expect(place(page)).toHaveCount(0);
  await expect(page).toHaveURL(GLOBE);
  await expect(page.locator(".globe-marker[data-chosen]")).toHaveCount(0);
  await page.goForward();
  await expect(place(page).getByRole("heading")).toHaveText("Rome, Colosseum");
  await place(page).getByRole("link", { name: "Schließen" }).click();
  await expect(place(page)).toHaveCount(0);
  await expect(page).toHaveURL(GLOBE);
  expect(errors).toEqual([]);
});

test("a group comes closer until it falls apart, or opens its newest place", async ({
  page,
  hasTouch,
}) => {
  skipOn4k(page);
  await openGlobe(page, `${GLOBE}?place=rome`);
  await place(page).getByRole("link", { name: "Schließen" }).click();
  for (let taps = 0; taps < 6 && !(await place(page).isVisible()); taps++) {
    const { distance } = (await stats(page)).view;
    expect(await hitMarker(page, hasTouch, "berlin")).toContain("potsdam");
    await expect
      .poll(
        async () => (await place(page).isVisible()) || (await stats(page)).view.distance < distance,
      )
      .toBe(true);
  }
  // Berlin and Potsdam never part, so the newer one opens. The list has only them, on narrow
  // screens once the place is closed; "Orte" lists all again.
  await expect(place(page).getByRole("heading")).toHaveText("Berlin, Brandenburg Gate");
  await expect(page).toHaveURL(`${GLOBE}?place=berlin`);
  await expect(list(page)).toBeVisible({ visible: isWide(page) });
  await place(page).getByRole("link", { name: "Schließen" }).click();
  await expect(list(page).getByRole("link")).toHaveText([/Berlin/, /Potsdam/]);
  await toggle(page).click();
  await toggle(page).click();
  await expect(list(page).getByRole("link")).toHaveCount(15);

  // A place that is not one of theirs takes their list away; the one of "Orte" stays.
  for (const own of [true, false]) {
    await openGlobe(page, `${GLOBE}?place=hamburg`);
    if (own) {
      await hitMarker(page, hasTouch, "potsdam");
      await expect(place(page).getByRole("heading")).toHaveText("Berlin, Brandenburg Gate");
      await expect.poll(async () => (await stats(page)).view.latitude).toBeCloseTo(52.52, 1);
    } else await toggle(page).click();
    await expect(list(page)).toBeVisible({ visible: !own || isWide(page) });
    await hitMarker(page, hasTouch, "rome");
    await expect(place(page).getByRole("heading")).toHaveText("Rome, Colosseum");
    await expect(list(page)).toBeVisible({ visible: !own && isWide(page) });
    await place(page).getByRole("link", { name: "Schließen" }).click();
    await expect(list(page)).toBeVisible({ visible: !own });
  }
});

test("the list opens the same places with the keyboard", async ({ page }) => {
  await openGlobe(page);
  await expect(list(page)).toBeHidden();
  await toggle(page).press("Enter");
  await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
  await saveScreenshot(page, "jannegram-places");
  await expectNoHorizontalOverflow(page);
  const fiji = page.getByRole("link", { name: "Fiji, Taveuni" });
  await fiji.press("Enter");
  await expect(place(page).getByRole("heading")).toBeFocused();
  await expect.poll(async () => (await stats(page)).view.longitude).toBeCloseTo(-179.97, 1);

  // Beside the globe the list stays; on narrow screens the place takes its half.
  await expect(list(page)).toBeVisible({ visible: isWide(page) });
  await expect(toggle(page)).toHaveAttribute("aria-expanded", String(isWide(page)));
  if (isWide(page)) await expect(fiji).toHaveAttribute("aria-current", "true");
  await page.keyboard.press("Escape");
  await expect(place(page)).toHaveCount(0);
  await expect(fiji).toBeFocused();

  // On narrow screens "Orte" brings the list back in the place's half.
  await fiji.press("Enter");
  await expect(place(page)).toBeVisible();
  if (!isWide(page)) {
    await toggle(page).click();
    await expect(place(page)).toHaveCount(0);
    await expect(list(page)).toBeVisible();
    await expect(page).toHaveURL(GLOBE);
  }
});

test("a shared link opens its place, whose images go round", async ({ page, hasTouch }) => {
  skipOn4k(page);
  await openGlobe(page, `${GLOBE}?place=berlin`);
  const images = place(page).locator("a[data-lightbox]").filter({ visible: true });
  await expect(place(page)).toContainText("17.05.2026");
  await expect(place(page)).toContainText("#city #gate");
  await expect(place(page)).toContainText("1 / 3");
  await place(page).getByRole("button", { name: "Vorheriges Bild" }).click();
  await expect(place(page)).toContainText("3 / 3");
  await place(page).getByRole("button", { name: "Nächstes Bild" }).click();
  await expect(images).toHaveAccessibleName("Bild 1 von 3");
  if (hasTouch) {
    const box = (await images.boundingBox())!;
    const [x, y] = [box.x + box.width * 0.75, box.y + box.height / 2];
    await touch(
      page,
      steps(5).map((part) => [{ x: x - 100 * part, y }]),
    );
    await expect(images).toHaveAccessibleName("Bild 2 von 3");
    await place(page).getByRole("button", { name: "Vorheriges Bild" }).click();
  }

  // Large in the lightbox; Escape closes only that, and the place shows the image seen last.
  await images.click();
  const lightbox = page.getByRole("dialog");
  await expect(lightbox).toHaveAccessibleName("Bild 1 von 3");
  await page.keyboard.press("ArrowRight");
  await expect(lightbox).toHaveAccessibleName("Bild 2 von 3");
  await page.keyboard.press("Escape");
  await expect(lightbox).toBeHidden();
  await expect(images).toHaveAccessibleName("Bild 2 von 3");
  await expect(images).toBeFocused();

  // Nothing was opened before it, so closing stays on the page.
  await page.keyboard.press("Escape");
  await expect(place(page)).toHaveCount(0);
  await expect(page).toHaveURL(GLOBE);
  await page.goto(`${GLOBE}?place=nowhere`);
  await expect(page.locator("[data-jannegram]")).toHaveAttribute("data-jannegram", "ready");
  await expect(place(page)).toHaveCount(0);
});

test("draws only while something moves, and flies only if that is welcome", async ({ page }) => {
  skipOn4k(page);
  await openGlobe(page);
  // The large earth may still arrive and asks for one more frame.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  const { frames } = await stats(page);
  await page.waitForTimeout(500);
  expect((await stats(page)).frames).toBe(frames);

  const pulse = () =>
    page
      .locator(".globe-marker > span")
      .first()
      .evaluate((dot) => getComputedStyle(dot).animationIterationCount);
  expect(await pulse()).toBe("1");
  await toggle(page).click();
  await page.getByRole("link", { name: "Tokyo" }).click();
  await expect.poll(async () => (await stats(page)).view.latitude).toBeCloseTo(35.7, 1);
  expect((await stats(page)).frames - frames).toBeLessThan(5);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  expect(await pulse()).toBe("infinite");
  const before = (await stats(page)).frames;
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Rio de Janeiro" }).click();
  await expect.poll(async () => (await stats(page)).view.latitude).toBeCloseTo(-22.95, 1);
  expect((await stats(page)).frames - before).toBeGreaterThan(5);
});

test("goes on after the browser took its WebGL context away", async ({ page }) => {
  skipOn4k(page);
  await openGlobe(page, `${GLOBE}?place=tokyo`);
  const { view } = await stats(page);
  expect(view.latitude).toBeCloseTo(35.7, 1);

  // Taken and given back, as iOS does it.
  // The frames count from the loss itself: asked for later, the next one may be drawn already.
  const frames = await canvas(page).evaluate(
    (element: HTMLCanvasElement) =>
      new Promise<number>((resolve) => {
        const extension = element.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
        const lost = () => {
          resolve((element as unknown as { globeStats: () => GlobeStats }).globeStats().frames);
          setTimeout(() => extension.restoreContext(), 200);
        };
        element.addEventListener("webglcontextlost", lost, { once: true });
        extension.loseContext();
      }),
  );
  expect((await stats(page)).losses).toBe(1);
  await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(frames);
  expect((await stats(page)).view).toEqual(view);

  // Never given back: a new globe takes over where the old one was. And another one after it, even
  // if nobody touched it.
  for (let time = 1; time <= 2; time++) {
    await canvas(page).evaluate((element: HTMLCanvasElement) => {
      element.dataset.old = "";
      element.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
    });
    await expect(page.locator("canvas[data-old]")).toHaveCount(0);
    await expect(canvas(page)).toHaveCount(1);
    await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(0);
    expect((await stats(page)).view).toEqual(view);
  }
});

test("without WebGL the list is the page and opens every place", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(GLOBE);
  await expect(page.locator("[data-jannegram]")).toHaveAttribute("data-jannegram", "unavailable");
  await expect(list(page).getByRole("link")).toHaveCount(15);
  await expect(toggle(page)).toHaveCount(0);
  await expect(page.getByText("NASA Earth Observatory")).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await page.getByRole("link", { name: "Rome" }).click();
  await expect(place(page).getByRole("heading")).toBeFocused();
  await expect(place(page).getByRole("heading")).toBeInViewport();
  await expectNoHorizontalOverflow(page);
  await page.goBack();
  await expect(place(page)).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the list leads to every place and back", async ({ page }) => {
    await page.goto(GLOBE);
    await expect(page.getByRole("link", { name: "Fiji, Taveuni" })).toBeVisible();
    await expect(toggle(page)).toBeHidden();
    await page.getByRole("link", { name: "Rome" }).click();
    await expect(page).toHaveURL(`${GLOBE}?place=rome`);
    await expect(place(page).getByRole("heading")).toBeInViewport();
    await expect(place(page).locator("a[data-lightbox]")).toHaveCount(8);
    await expect(place(page).locator("img").first()).toBeVisible();
    await expect(place(page).getByRole("button")).toHaveCount(0);
    await place(page).getByRole("link", { name: "Schließen" }).click();
    await expect(page).toHaveURL(GLOBE);
  });
});
