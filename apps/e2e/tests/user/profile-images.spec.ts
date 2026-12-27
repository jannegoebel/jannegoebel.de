import { expect, type Page, test } from "@playwright/test";
import { PHOTO } from "../../src/dev-image.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { DASHBOARD_URL } from "../../src/environment.ts";
import { emptyModule } from "../../src/internal-api.ts";

// The profile images. In the user project, alone: the sidebar of every page shows one of them.

const photo = (name: string) => ({ name, mimeType: "image/jpeg", buffer: PHOTO });
const tiles = (page: Page) =>
  page.getByRole("list", { name: "Profilbilder" }).getByRole("listitem");
const files = (page: Page) => page.locator('input[type="file"]');
const sidebar = (page: Page) => page.getByRole("complementary", { name: "Navigation" });

test.afterEach(({ page }) => emptyModule(page, "/profile-images"));

test("profile images: several at once, one that is none, and deleting", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`${DASHBOARD_URL}/profile-images`);
  await expect(page.getByText("Noch keine Bilder.")).toBeVisible();
  // Without any the sidebar has the logo.
  await expect(sidebar(page).locator('img[src="/avatar-mark-mono.png"]')).toBeVisible();
  await onEveryDevice(
    page,
    "dashboard-profile-images-empty",
    "Noch keine Bilder. Die Kontaktseite zeigt nur die Icons.",
  );

  await files(page).setInputFiles([
    photo("eins.jpg"),
    photo("zwei.jpg"),
    { name: "text.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no image") },
  ]);
  const removes = page.getByRole("button", { name: /^Löschen: / });
  await expect(removes).toHaveCount(2, { timeout: 30_000 });
  const failed = tiles(page).filter({ hasText: "text.jpg" });
  await expect(failed).toContainText("Die Datei ließ sich nicht als Bild lesen.", {
    timeout: 20_000,
  });
  await expect(sidebar(page).locator('[data-slot="sidebar-photo"]')).toBeVisible();
  await onEveryDevice(page, "dashboard-profile-images", "text.jpg", { reload: false });
  await failed.getByRole("button", { name: "Entfernen: text.jpg" }).click();
  await expect(tiles(page)).toHaveCount(2);

  await removes.first().click();
  const remove = page.getByRole("dialog", { name: "Profilbild löschen?" });
  await expect(remove.locator("img")).toBeVisible();
  await expect(remove.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  await onEveryDevice(page, "dashboard-profile-image-delete", "Profilbild löschen?", {
    reload: false,
    settled: () => expect(remove).toHaveCSS("opacity", "1"),
  });
  await remove.getByRole("button", { name: "Löschen" }).click();
  await expect(tiles(page)).toHaveCount(1);
});

test("a running upload can be cancelled; others go on", async ({ page }) => {
  await page.goto(`${DASHBOARD_URL}/profile-images`);
  // The first file never arrives at the bucket.
  let held = false;
  await page.route("**/uploads/**", async (route) => {
    if (route.request().method() === "PUT" && !held) {
      held = true;
      return;
    }
    await route.continue();
  });
  await files(page).setInputFiles(photo("langsam.jpg"));
  const cancel = page.getByRole("button", { name: "Abbrechen: langsam.jpg" });
  await expect(cancel).toBeVisible();
  await expect.poll(() => held).toBe(true);
  await files(page).setInputFiles(photo("schnell.jpg"));
  await expect(page.getByRole("button", { name: /^Löschen: / })).toHaveCount(1, {
    timeout: 20_000,
  });
  await cancel.click();
  await expect(tiles(page)).toHaveCount(1);
  await page.reload();
  await expect(tiles(page)).toHaveCount(1);
});
