import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { uploadPhoto } from "../../src/dev-image.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { S3_URL, WEBSITE_URL } from "../../src/environment.ts";
import { emptyModule, internalApi } from "../../src/internal-api.ts";

// Landmarks on the website. In the user project, alone: other tests expect Jannegram to be empty.
// How the globe turns and zooms is in tests/globe.spec.ts, with sample places on every device.

const JANNEGRAM = `${WEBSITE_URL}/jannegram`;
const both = (de: string, en = de) => ({ de, en });

async function addLandmark(
  page: Page,
  name: { de: string; en: string },
  [latitude, longitude]: [number, number],
  { images = 1, ...change }: { images?: number; date?: string | null; tags?: string[] } = {},
): Promise<string> {
  const uploads = [];
  for (let index = 0; index < images; index++) {
    const image = await uploadPhoto(page.request);
    uploads.push({ image, alt: both(`Foto ${index + 1}`, `Photo ${index + 1}`) });
  }
  const { id } = await internalApi(page, "post", "/landmarks", {
    name,
    location: {
      label: name.de,
      street: null,
      postcode: null,
      city: null,
      countryCode: null,
      coordinates: { latitude, longitude },
      providerId: null,
    },
    date: null,
    tags: [],
    images: uploads,
    ...change,
  });
  return id;
}

const place = (page: Page) => page.getByRole("article");
const places = (page: Page) => page.locator("#places").getByRole("link");
const isReady = (page: Page) =>
  expect(page.locator("[data-jannegram]")).toHaveAttribute("data-jannegram", "ready");

test.afterEach(({ page }) => emptyModule(page, "/landmarks"));

test("the landmarks of the dashboard, on the globe and in the list", async ({ page }) => {
  test.setTimeout(240_000);
  const errors = collectBrowserErrors(page);
  const lake = await addLandmark(page, both("Beispielsee", "Example lake"), [47.6, 9.4], {
    date: "2026-09-14",
    tags: ["see", "wandern"],
    images: 2,
  });
  await addLandmark(page, both("Beispielberg", "Example mountain"), [47.4, 10.98], {
    date: "2025-06-08",
  });
  await addLandmark(page, both("Beispielküste", "Example coast"), [38.7, -9.2]);
  await addLandmark(
    page,
    both(
      "Ein Beispielort mit einem so langen Namen, dass er auf dem iPhone über mehrere Zeilen läuft",
      "A long name",
    ),
    [55.7, 12.6],
    { date: "2024-05-04", tags: Array.from({ length: 12 }, (_, index) => `beispiel-${index}`) },
  );

  const hosts = new Set<string>();
  page.on("request", (request) => {
    if (request.url().startsWith("http")) hosts.add(new URL(request.url()).origin);
  });
  await expect(async () => {
    await page.goto(JANNEGRAM);
    // The list is closed at first, so its links have no role yet.
    await expect(page.locator("#places a")).toHaveCount(4, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expect(page).toHaveTitle("Jannegram · janne göbel");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Jannegram");
  await expect(page.locator('header [data-entry="jannegram"]')).toHaveAttribute(
    "aria-current",
    "page",
  );
  const settled = () => isReady(page);
  await onEveryDevice(page, "website-jannegram", "NASA Earth Observatory", { settled });

  // Newest first, without a date at the end.
  await page.getByRole("button", { name: "Orte" }).click();
  await expect(places(page)).toHaveText([
    "Beispielsee14.09.2026",
    "Beispielberg08.06.2025",
    /^Ein Beispielort.*04\.05\.2024$/,
    "Beispielküste",
  ]);
  await onEveryDevice(page, "website-jannegram-places", "Beispielberg", { reload: false });
  await places(page).first().click();
  await expect(page).toHaveURL(`${JANNEGRAM}?place=${lake}`);
  await expect(place(page)).toContainText("#see #wandern");

  // The address alone opens it, on every device and in English.
  const imageLoaded = async () => {
    await isReady(page);
    const image = place(page).getByRole("img");
    await expect(image).toHaveJSProperty("complete", true);
    await expect(image.locator("..")).toHaveCSS("opacity", "1");
  };
  await onEveryDevice(page, "website-jannegram-place", "Beispielsee", { settled: imageLoaded });
  await expect(place(page).getByRole("img")).toHaveAccessibleName("Foto 1");
  await place(page).getByRole("link", { name: "Bild 1 von 2" }).click();
  await expect(page.getByRole("dialog").getByRole("img")).toHaveJSProperty("complete", true);
  await page.keyboard.press("Escape");
  await page.goto(JANNEGRAM);
  await isReady(page);
  await page.getByRole("button", { name: "Orte" }).click();
  await places(page).nth(2).click();
  await onEveryDevice(page, "website-jannegram-long", "04.05.2024", { settled: imageLoaded });
  await page.goto(`${WEBSITE_URL}/en/jannegram?place=${lake}`);
  await expect(place(page)).toContainText("Sep 14, 2026");
  await expect(place(page).getByRole("heading")).toHaveText("Example lake");
  await isReady(page);
  await place(page).getByRole("link", { name: "Close" }).click();
  await expect(page).toHaveURL(`${WEBSITE_URL}/en/jannegram`);
  await onEveryDevice(page, "website-jannegram-en", "NASA Earth Observatory", { settled });

  const sitemap = await (await page.request.get(`${WEBSITE_URL}/sitemap.xml`)).text();
  expect(sitemap).toContain(`<loc>${WEBSITE_URL}/en/jannegram</loc>`);
  expect([...hosts].sort()).toEqual([WEBSITE_URL, S3_URL].sort());
  expect(errors).toEqual([]);
});

test("only Jannegram loads the globe", async ({ page }) => {
  await addLandmark(page, both("Beispielsee"), [47.6, 9.4]);
  /** What the scripts of a page weigh, and whether three.js is among them. */
  const scriptsOf = async (path: string) => {
    const bodies: Promise<string>[] = [];
    const collect = (response: { url: () => string; text: () => Promise<string> }) => {
      if (new URL(response.url()).pathname.endsWith(".js")) bodies.push(response.text());
    };
    page.on("response", collect);
    await page.goto(WEBSITE_URL + path);
    await page.waitForLoadState("networkidle");
    page.off("response", collect);
    const scripts = await Promise.all(bodies);
    return {
      size: scripts.reduce((sum, script) => sum + script.length, 0),
      hasThree: scripts.some((script) => script.includes("webglcontextlost")),
    };
  };
  await expect(async () => {
    expect((await scriptsOf("/jannegram")).hasThree).toBe(true);
  }).toPass({ timeout: 20_000 });
  for (const path of ["/", "/lebenslauf", "/kontakt"]) {
    const { size, hasThree } = await scriptsOf(path);
    expect(hasThree, path).toBe(false);
    expect(size, path).toBeLessThan(20_000);
  }
});
