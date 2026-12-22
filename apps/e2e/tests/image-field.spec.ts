import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../src/browser-errors.ts";
import { API_URL, DASHBOARD_URL } from "../src/environment.ts";
import { saveScreenshot } from "../src/screenshot.ts";
import { forEachTheme } from "../src/themes.ts";

const PHOTO = await readFile(new URL("../fixtures/photo.jpg", import.meta.url));

/** The field itself, not the card that shows what was saved. */
const field = (page: Page) => page.getByRole("main").locator('[data-slot="field"]');

async function choose(page: Page, file: { name: string; mimeType: string; buffer: Buffer }) {
  await page.locator('input[type="file"]').setInputFiles(file);
}

test("a photo goes to the bucket and comes back as sizes", async ({ page }) => {
  const errors = collectBrowserErrors(page);
  await page.goto(`${DASHBOARD_URL}/dev/image-field`);
  await choose(page, { name: "photo.jpg", mimeType: "image/jpeg", buffer: PHOTO });

  // Uploading and creating the sizes may be too quick to see; the result is not.
  await expect(field(page).getByText("1600 × 900")).toBeVisible({ timeout: 20_000 });
  await expect(field(page).getByText("4 Größen · WebP")).toBeVisible();
  const thumbnail = field(page).locator("img");
  await expect(thumbnail).toHaveAttribute(
    "src",
    /\/e2e\/uploads\/[0-9a-f]{24}\/480-[0-9a-f]{32}\.webp$/,
  );
  // The variant loads from the bucket without a session.
  await expect
    .poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth))
    .toBe(480);

  await page.getByRole("button", { name: "Entfernen" }).click();
  await expect(page.getByText("Bild hierher ziehen oder")).toBeVisible();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(field(page).getByText("1600 × 900")).toBeVisible();
  expect(errors).toEqual([]);
});

test("refuses other formats and large files before uploading", async ({ page }) => {
  await page.goto(`${DASHBOARD_URL}/dev/image-field`);
  const uploads: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/internal/v1/uploads")) uploads.push(request.url());
  });

  await choose(page, {
    name: "logo.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await expect(
    page.getByText("Dieses Format wird nicht unterstützt. Erlaubt sind JPG, PNG, WebP und AVIF."),
  ).toBeVisible();

  await choose(page, {
    name: "huge.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(30 * 1024 * 1024 + 1),
  });
  await expect(page.getByText("Die Datei ist zu groß, erlaubt sind 30 MB.")).toBeVisible();
  expect(uploads).toEqual([]);
});

test("a file that only claims to be a photo fails in the worker", async ({ page }) => {
  await page.goto(`${DASHBOARD_URL}/dev/image-field`);
  await choose(page, {
    name: "notes.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not a photo"),
  });
  await expect(page.getByText("Die Datei ließ sich nicht als Bild lesen.")).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByRole("button", { name: "Andere Datei wählen" })).toBeVisible();
});

test("saving makes it the dev image", async ({ page }, testInfo) => {
  // There is one dev image; one device is enough to save it.
  test.skip(testInfo.project.name !== "macbook", "saved once, on the MacBook");
  await page.goto(`${DASHBOARD_URL}/dev/image-field`);
  await choose(page, { name: "photo.jpg", mimeType: "image/jpeg", buffer: PHOTO });
  await expect(field(page).getByText("1600 × 900")).toBeVisible({ timeout: 20_000 });

  await page.getByRole("button", { name: "Save" }).click();
  const variants = page.getByTestId("dev-image-variants");
  await expect(variants.getByRole("link")).toHaveText([
    "480 × 270",
    "960 × 540",
    "1440 × 810",
    "1600 × 900",
  ]);
  await page.reload();
  await expect(variants.getByRole("link")).toHaveCount(4);
});

forEachTheme((theme) => {
  test(`shows the sizes being created (${theme})`, async ({ page }) => {
    // Holds the answer to completing, so the state stays long enough to look at.
    await page.route(`${API_URL}/internal/v1/uploads/*/complete`, () => {});
    await page.goto(`${DASHBOARD_URL}/dev/image-field`);
    await choose(page, { name: "photo.jpg", mimeType: "image/jpeg", buffer: PHOTO });
    await expect(field(page).getByText("Varianten werden erstellt")).toBeVisible();
    await saveScreenshot(page, `dashboard-dev-image-field-processing-${theme}`);
  });
});
