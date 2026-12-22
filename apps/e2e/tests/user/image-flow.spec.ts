import { expect, type Page, test } from "@playwright/test";
import { PHOTO } from "../../src/dev-image.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { DASHBOARD_URL, WEBSITE_URL } from "../../src/environment.ts";

// An image the whole way, through the pages only: chosen in the dashboard, saved, shown by the
// website, replaced. Here in the user project, alone: other tests set the dev image too.

const UPLOAD_ID = /\/e2e\/uploads\/([0-9a-f]{24})\//;
const field = (page: Page) => page.getByRole("main").locator('[data-slot="field"]');

/** Chooses the photo in the field, waits for its sizes and saves; returns the new upload's id. */
async function uploadAndSave(page: Page, previous?: string): Promise<string> {
  await page.locator('input[type="file"]').setInputFiles({
    name: "photo.jpg",
    mimeType: "image/jpeg",
    buffer: PHOTO,
  });
  const thumbnail = field(page).locator("img");
  // A new upload, not the one shown before.
  await expect(async () => {
    const id = UPLOAD_ID.exec((await thumbnail.getAttribute("src")) ?? "")?.[1];
    expect(id).toBeTruthy();
    expect(id).not.toBe(previous);
  }).toPass({ timeout: 20_000 });
  await expect(field(page).getByText("1600 × 900")).toBeVisible();
  const id = UPLOAD_ID.exec((await thumbnail.getAttribute("src"))!)![1]!;

  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved", { exact: true }).first()).toBeVisible();
  await expect(page.getByTestId("dev-image-variants").getByRole("link").first()).toHaveAttribute(
    "href",
    new RegExp(`/uploads/${id}/480-`),
  );
  return id;
}

/** The upload each width of the website's /dev/image shows. */
async function shownOnWebsite(page: Page): Promise<string[]> {
  await page.goto(`${WEBSITE_URL}/dev/image`);
  const images = page.locator("figure img");
  await expect(images).toHaveCount(3);
  return images
    .evaluateAll((elements) => elements.map((element) => element.getAttribute("src") ?? ""))
    .then((sources) => sources.map((source) => UPLOAD_ID.exec(source)?.[1] ?? ""));
}

test("an image from the dashboard to the website, replaced", async ({ page, request }) => {
  await page.goto(`${DASHBOARD_URL}/dev/image-field`);
  const first = await uploadAndSave(page);
  await onEveryDevice(page, "dashboard-dev-image-field-saved", "Cover image");

  expect(await shownOnWebsite(page)).toEqual([first, first, first]);
  const oldVariant = await page.locator('figure[data-width="text"] img').getAttribute("src");
  await onEveryDevice(page, "website-dev-image-saved", "Image");

  // Replacing it: the field shows the saved one, "Ersetzen" chooses a new file.
  await page.goto(`${DASHBOARD_URL}/dev/image-field`);
  await expect(page.getByRole("button", { name: "Ersetzen" })).toBeVisible();
  const second = await uploadAndSave(page, first);
  expect(second).not.toBe(first);

  expect(await shownOnWebsite(page)).toEqual([second, second, second]);
  // The old one is released, not gone: restoring it stays possible for 7 days.
  expect((await request.get(oldVariant!)).status()).toBe(200);
});
