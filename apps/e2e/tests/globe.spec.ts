import { expect, type Page, test } from "@playwright/test";
import { WEBSITE_URL } from "../src/environment.ts";

// The Jannegram globe on the website's /dev/globe. Nobody can look into a canvas, so the page tells
// what it shows (`globeStats`). Still from the start, so a marker is where the test aims at.
test.use({ contextOptions: { reducedMotion: "reduce" } });

/** What the tests need of `GlobeStats` in the website's `scene.ts`. */
interface GlobeStats {
  frames: number;
  view: { latitude: number; longitude: number; distance: number };
  markers: { ids: string[]; x: number; y: number }[];
  spinning: boolean;
  losses: number;
}

const stats = (page: Page): Promise<GlobeStats> =>
  page.evaluate(() => (window as unknown as { globeStats: () => GlobeStats }).globeStats());
const scrolled = (page: Page) => page.locator("main").evaluate((main) => main.scrollTop);

async function openGlobe(page: Page) {
  await page.goto(`${WEBSITE_URL}/dev/globe`);
  await expect(page.locator("[data-globe]")).toHaveAttribute("data-globe", "ready");
  return page.locator("[data-globe] canvas");
}

/** The middle of the canvas on the page. */
async function middleOf(page: Page) {
  const box = (await page.locator("[data-globe] canvas").boundingBox())!;
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, box };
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

/** Taps or clicks the marker with exactly these places. */
async function hitMarker(page: Page, isTouch: boolean, wanted: (ids: string[]) => boolean) {
  const marker = (await stats(page)).markers.find(({ ids }) => wanted(ids))!;
  const { box } = await middleOf(page);
  const [x, y] = [box.x + marker.x, box.y + marker.y];
  if (isTouch) await page.touchscreen.tap(x, y);
  else await page.mouse.click(x, y);
  return marker;
}

const steps = (count: number) => Array.from({ length: count + 1 }, (_, step) => step / count);

test("turns sideways and leaves upwards to the page", async ({ page, hasTouch }) => {
  await openGlobe(page);
  const { x, y } = await middleOf(page);
  const before = (await stats(page)).view;

  if (hasTouch)
    await touch(
      page,
      steps(10).map((part) => [{ x: x + 100 * part, y }]),
    );
  else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 100, y, { steps: 10 });
    await page.mouse.up();
  }
  await expect
    .poll(async () => (await stats(page)).view.longitude)
    .toBeLessThan(before.longitude - 5);
  expect(await scrolled(page)).toBe(0);

  // The list below may be shorter than the screen; make sure there is something to scroll.
  await page.locator("main").evaluate((main) => {
    (main.lastElementChild as HTMLElement).style.minHeight = "200vh";
    main.append(Object.assign(document.createElement("div"), { style: "height: 200vh" }));
  });
  const { view } = await stats(page);
  if (hasTouch)
    await touch(
      page,
      steps(10).map((part) => [{ x, y: y - 100 * part }]),
    );
  else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(0, 100);
  }
  await expect.poll(() => scrolled(page)).toBeGreaterThan(20);
  expect((await stats(page)).view).toEqual(view);
});

test("comes closer with two fingers or Ctrl and the wheel", async ({ page, hasTouch }) => {
  await openGlobe(page);
  const { x, y } = await middleOf(page);
  if (hasTouch) {
    const spread = (part: number) => [
      { x: x - 40 - 60 * part, y },
      { x: x + 40 + 60 * part, y },
    ];
    await touch(page, steps(10).map(spread));
  } else {
    await page.mouse.move(x, y);
    await page.keyboard.down("Control");
    for (let turn = 0; turn < 4; turn++) await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
  }
  await expect.poll(async () => (await stats(page)).view.distance).toBeLessThan(3);
  expect(await scrolled(page)).toBe(0);
  expect(await page.evaluate(() => visualViewport!.scale)).toBe(1);
});

test("a marker opens its place, a group comes closer or lists its places", async ({
  page,
  hasTouch,
}) => {
  await openGlobe(page);
  const sheet = page.getByRole("dialog");
  await hitMarker(page, hasTouch, (ids) => ids.join() === "reykjavik");
  await expect(sheet.getByRole("heading")).toHaveText("Reykjavík, Hallgrímskirkja");
  await sheet.getByRole("button", { name: "Close" }).click();
  await expect(sheet).toHaveCount(0);

  // Berlin and Potsdam stay one marker; everything around them falls apart on the way.
  for (let taps = 0; taps < 8 && (await sheet.count()) === 0; taps++) {
    const { distance } = (await stats(page)).view;
    const { ids } = await hitMarker(page, hasTouch, (group) => group.includes("berlin"));
    expect(ids).toContain("potsdam");
    await expect
      .poll(async () => (await sheet.count()) > 0 || (await stats(page)).view.distance < distance)
      .toBe(true);
  }
  await expect(sheet.getByRole("heading")).toHaveText(/places close together/);
  await sheet.getByRole("button", { name: "Potsdam" }).click();
  await expect(sheet.getByRole("heading")).toHaveText("Potsdam, Sanssouci");
  await expect.poll(async () => (await stats(page)).view.latitude).toBeCloseTo(52.4, 1);
});

test("the list opens the same places without the globe", async ({ page }) => {
  await openGlobe(page);
  const fiji = page.getByRole("button", { name: "Fiji, Taveuni" });
  await fiji.press("Enter");
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading")).toBeFocused();
  await expect.poll(async () => (await stats(page)).view.longitude).toBeCloseTo(-179.97, 1);
  await page.keyboard.press("Escape");
  await expect(sheet).toHaveCount(0);
  await expect(fiji).toBeFocused();
});

test("draws only while something moves, and turns by itself only if that is welcome", async ({
  page,
}) => {
  await openGlobe(page);
  // The large texture may still arrive and asks for one more frame.
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
  const { frames } = await stats(page);
  await page.waitForTimeout(500);
  expect((await stats(page)).frames).toBe(frames);

  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(frames + 5);
  expect((await stats(page)).spinning).toBe(true);

  // Scrolled away, nothing is drawn.
  await page.locator("main").evaluate((main) => {
    main.append(Object.assign(document.createElement("div"), { style: "height: 300vh" }));
    main.scrollTop = main.scrollHeight;
  });
  await page.waitForTimeout(300);
  const away = (await stats(page)).frames;
  await page.waitForTimeout(500);
  expect((await stats(page)).frames).toBe(away);
});

test("goes on after the browser took its WebGL context away", async ({ page }) => {
  const canvas = await openGlobe(page);
  await page.getByRole("button", { name: "Tokyo" }).click();
  await expect.poll(async () => (await stats(page)).view.latitude).toBeCloseTo(35.7, 1);
  const { view } = await stats(page);

  // Taken and given back, as iOS does it.
  await canvas.evaluate((element: HTMLCanvasElement) => {
    const extension = element.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
    extension.loseContext();
    setTimeout(() => extension.restoreContext(), 200);
  });
  await expect.poll(async () => (await stats(page)).losses).toBe(1);
  const { frames } = await stats(page);
  await expect.poll(async () => (await stats(page)).frames).toBeGreaterThan(frames);
  expect((await stats(page)).view).toEqual(view);

  // Never given back: a new globe takes over where the old one was.
  await canvas.evaluate((element: HTMLCanvasElement) => {
    element.dataset.old = "";
    element.getContext("webgl2")!.getExtension("WEBGL_lose_context")!.loseContext();
  });
  await expect(page.locator("canvas[data-old]")).toHaveCount(0);
  await expect.poll(async () => (await stats(page))?.frames ?? 0).toBeGreaterThan(0);
  expect((await stats(page)).view.latitude).toBeCloseTo(view.latitude, 1);
  expect((await stats(page)).view.longitude).toBeCloseTo(view.longitude, 1);
});

test("without WebGL the list still opens every place", async ({ page }) => {
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await page.goto(`${WEBSITE_URL}/dev/globe`);
  await expect(page.getByText("No globe here.")).toBeVisible();
  await page.getByRole("button", { name: "Rome" }).click();
  await expect(page.getByRole("dialog").getByRole("heading")).toHaveText("Rome, Colosseum");
});
