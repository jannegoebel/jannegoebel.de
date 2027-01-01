import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { PHOTO, uploadPhoto } from "../../src/dev-image.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { save, saveStatus } from "../../src/editor.ts";
import { DASHBOARD_URL } from "../../src/environment.ts";
import { emptyModule, internalApi } from "../../src/internal-api.ts";

// Jannegram in the dashboard. In the user project, alone: other tests expect it to be empty. The
// places come from src/substitute-server.ts.

const JANNEGRAM = `${DASHBOARD_URL}/jannegram`;
const both = (de: string, en = de) => ({ de, en });
const LAKE = {
  label: "Beispielsee",
  street: null,
  postcode: null,
  city: null,
  countryCode: "CH",
  coordinates: { latitude: 47.6, longitude: 9.4 },
  providerId: "osm:N2",
};

const photo = (name: string) => ({ name, mimeType: "image/jpeg", buffer: PHOTO });
const files = (page: Page) => page.locator('input[type="file"]');
const textbox = (page: Page, name: string) => page.getByRole("textbox", { name });
const search = (page: Page) => page.getByRole("combobox", { name: "Ort suchen" });
const hits = (page: Page) => page.getByRole("listbox", { name: "Ort suchen" }).getByRole("option");
const chosen = (page: Page) => page.locator('[data-slot="chosen-place"]');
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const thumbs = (page: Page) =>
  page.getByRole("list", { name: "Bilder" }).getByRole("button", { name: /^Bild \d+$/ });
const rows = (page: Page) => page.getByRole("main").getByRole("listitem");
const tab = (page: Page, field: string, name: "DE" | "EN") =>
  page.getByRole("tablist", { name: `${field}: Sprache` }).getByRole("tab", { name });

const createLandmark = async (page: Page, change: object = {}) =>
  internalApi(page, "post", "/landmarks", {
    name: both("Beispielsee", "Example lake"),
    location: LAKE,
    date: "2026-09-14",
    tags: ["see"],
    images: [{ image: await uploadPhoto(page.request), alt: both("Ufer", "Shore") }],
    ...change,
  });

test.afterEach(({ page }) => emptyModule(page, "/landmarks"));

test("a landmark: create, check, change, delete", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = collectBrowserErrors(page);
  await page.goto(JANNEGRAM);
  await page.getByRole("link", { name: "Landmark anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Neues Landmark");

  // Everything is checked before it is sent; the first problem gets the focus.
  const tags = page.getByPlaceholder("Tag hinzufügen");
  await tags.fill("Berge,");
  await button(page, "Speichern").click();
  await expect(page.getByText("Bitte ausfüllen.")).toHaveCount(3);
  await expect(search(page)).toBeFocused();
  await onEveryDevice(page, "dashboard-landmark-invalid", "Neues Landmark", { reload: false });

  // The arrow keys and Enter choose a hit, which names the landmark.
  await search(page).fill("bei");
  await expect(hits(page)).toHaveText([
    "BeispielturmBeispielstraße 1, 10117 Berlin, Deutschland",
    "BeispielseeSchweiz",
    "Beispielmeer",
  ]);
  await expect(page.getByText("© OpenStreetMap")).toBeVisible();
  await expect(page.locator('[data-slot="place-hits"][aria-busy]')).toHaveCount(0);
  await onEveryDevice(page, "dashboard-landmark-hits", "© OpenStreetMap", { reload: false });
  await search(page).press("Escape");
  await expect(hits(page)).toHaveCount(0);
  await expect(search(page)).toHaveValue("bei");
  await search(page).press("ArrowDown");
  await search(page).press("ArrowDown");
  await expect(hits(page).nth(1)).toHaveAttribute("aria-selected", "true");
  await search(page).press("Enter");
  await expect(chosen(page)).toHaveText("Beispielsee, Schweiz47.60000, 9.40000");
  await expect(search(page)).toBeFocused();
  await expect(search(page)).toHaveValue("");
  await expect(textbox(page, "Name")).toHaveValue("Beispielsee");
  // Another hit follows, until someone typed a name.
  await search(page).fill("beispielt");
  await hits(page).click();
  await expect(chosen(page)).toHaveText("Beispielturm, Deutschland52.51630, 13.37770");
  await tab(page, "Name", "EN").click();
  await expect(textbox(page, "Name")).toHaveValue("Beispielturm");
  await textbox(page, "Name").fill("Example lake");
  await search(page).fill("beispiels");
  await hits(page).click();
  await expect(chosen(page)).toContainText("Beispielsee, Schweiz");
  await expect(textbox(page, "Name")).toHaveValue("Example lake");
  await tab(page, "Name", "DE").click();
  await textbox(page, "Name").fill("Am See");

  // Several images at once; what is none says so, the others stay.
  await page.getByLabel("Datum").fill("2026-09-14");
  await files(page).setInputFiles([
    photo("eins.jpg"),
    photo("zwei.jpg"),
    { name: "text.jpg", mimeType: "image/jpeg", buffer: Buffer.from("no image") },
  ]);
  await expect(button(page, "Speichern")).toBeDisabled();
  await expect(page.getByText("text.jpg: Die Datei ließ sich nicht als Bild lesen.")).toBeVisible({
    timeout: 30_000,
  });
  await expect(thumbs(page)).toHaveCount(2, { timeout: 30_000 });
  await expect(button(page, "Speichern")).toBeEnabled();

  // Without alt text, saving opens the first such image, in the language that lacks it.
  await thumbs(page).first().click();
  await textbox(page, "Alt-Text von Bild 1").fill("Ufer");
  await tab(page, "Alt-Text von Bild 1", "EN").click();
  await textbox(page, "Alt-Text von Bild 1").fill("Shore");
  await thumbs(page).first().click();
  await expect(page.getByText("Ein Bild wählen, um den Alt-Text zu pflegen.")).toBeVisible();
  await button(page, "Speichern").click();
  await expect(textbox(page, "Alt-Text von Bild 2")).toBeFocused();
  await textbox(page, "Alt-Text von Bild 2").fill("Steg");
  await button(page, "Speichern").click();
  await expect(page.getByText("Englische Fassung fehlt.")).toBeVisible();
  await expect(textbox(page, "Alt-Text von Bild 2")).toHaveValue("");
  await onEveryDevice(page, "dashboard-landmark-alt", "Englische Fassung fehlt.", {
    reload: false,
  });
  await textbox(page, "Alt-Text von Bild 2").fill("Pier");

  // The chosen image moves and stays chosen; removing can be undone.
  await button(page, "Nach vorn").click();
  await expect(textbox(page, "Alt-Text von Bild 1")).toHaveValue("Pier");
  await expect(button(page, "Nach vorn")).toBeDisabled();
  await button(page, "Entfernen").click();
  await expect(thumbs(page)).toHaveCount(1);
  await button(page, "Rückgängig").click();
  await expect(thumbs(page)).toHaveCount(2);
  await thumbs(page).first().click();
  await expect(textbox(page, "Alt-Text von Bild 1")).toHaveValue("Pier");
  await onEveryDevice(page, "dashboard-landmark", "Alt-Text von Bild 1", { reload: false });

  await button(page, "Speichern").click();
  await expect(page).toHaveURL(JANNEGRAM);
  await expect(page.getByText("„Am See“ angelegt")).toBeVisible();
  await expect(rows(page)).toHaveText(["Am See14.09.2026 · 2 Bilder"]);
  const [created] = await internalApi(page, "get", "/landmarks");
  expect(created).toMatchObject({
    name: both("Am See", "Example lake"),
    location: LAKE,
    date: "2026-09-14",
    tags: ["Berge"],
    images: [{ alt: both("Steg", "Pier") }, { alt: both("Ufer", "Shore") }],
  });

  // Changed, it stays open; a reload shows what was saved.
  await rows(page).getByRole("link").click();
  await expect(button(page, "Speichern")).toBeDisabled();
  await page.getByLabel("Datum").fill("");
  await thumbs(page).last().click();
  await button(page, "Entfernen").click();
  await save(page);
  await page.reload();
  await expect(thumbs(page)).toHaveCount(1);
  await expect(page.getByLabel("Datum")).toHaveValue("");
  await expect(chosen(page)).toContainText("Beispielsee, Schweiz");

  // Deleting asks, and leads back to the list.
  await button(page, "Weitere Aktionen").click();
  await page.getByRole("menuitem", { name: "Löschen" }).click();
  const remove = page.getByRole("dialog", { name: "„Am See“ löschen?" });
  await expect(remove).toContainText("„Am See“ verschwindet sofort von der Website");
  const deleted = page.url();
  await remove.getByRole("button", { name: "Löschen" }).click();
  await expect(page).toHaveURL(JANNEGRAM);
  await expect(page.getByRole("heading", { name: "Noch keine Landmarks" })).toBeVisible();
  await page.goto(deleted);
  await expect(page.getByRole("alert")).toContainText("Dieses Landmark gibt es nicht");
  expect(errors).toEqual([]);
});

test("a place by hand: without a hit, and while the search is down", async ({ page }) => {
  test.setTimeout(120_000);
  const { id } = await createLandmark(page);
  await page.goto(`${JANNEGRAM}/${id}`);

  await search(page).fill("gibt es nicht");
  await expect(page.getByText("Kein Ort gefunden")).toBeVisible();
  await onEveryDevice(page, "dashboard-landmark-no-hits", "Kein Ort gefunden", { reload: false });
  await button(page, "Koordinaten eingeben").click();
  await expect(textbox(page, "Breitengrad")).toBeFocused();
  await expect(chosen(page)).toHaveCount(0);
  await textbox(page, "Breitengrad").fill("91");
  await button(page, "Speichern").click();
  await expect(page.getByText("Das passt hier nicht.")).toBeVisible();
  await expect(page.getByText("Bitte ausfüllen.")).toBeVisible();
  await expect(textbox(page, "Breitengrad")).toBeFocused();
  await onEveryDevice(page, "dashboard-landmark-by-hand", "Das passt hier nicht.", {
    reload: false,
  });
  // Back to the search, the chosen place is there again.
  await button(page, "Ort suchen").click();
  await expect(search(page)).toBeFocused();
  await expect(chosen(page)).toContainText("Beispielsee, Schweiz");

  // Down: the chosen place stays until coordinates replace it.
  await search(page).fill("ausfall");
  await expect(page.getByRole("alert")).toContainText("Die Suche geht gerade nicht", {
    timeout: 10_000,
  });
  await expect(button(page, "Nochmal versuchen")).toBeFocused();
  await expect(chosen(page)).toContainText("Beispielsee, Schweiz");
  await textbox(page, "Breitengrad").fill("52,52");
  await textbox(page, "Längengrad").fill("-13.405");
  await expect(chosen(page)).toHaveCount(0);
  await onEveryDevice(page, "dashboard-landmark-outage", "Die Suche geht gerade nicht", {
    reload: false,
  });
  await save(page);
  const [saved] = await internalApi(page, "get", "/landmarks");
  expect(saved.location).toEqual({
    ...LAKE,
    countryCode: null,
    coordinates: { latitude: 52.52, longitude: -13.405 },
    providerId: null,
  });
  await page.reload();
  await expect(textbox(page, "Breitengrad")).toHaveValue("52.52");
  await expect(textbox(page, "Längengrad")).toHaveValue("-13.405");
});

test("once the search works again, it shows its hits", async ({ page }) => {
  await page.route("**/internal/v1/locations?*", (route) => route.abort());
  await page.goto(`${JANNEGRAM}/new`);
  await search(page).fill("beispiel");
  await expect(button(page, "Nochmal versuchen")).toBeFocused();
  await expect(saveStatus(page)).toHaveText("");
  await page.keyboard.press("Enter");
  await expect(button(page, "Nochmal versuchen")).toBeVisible();
  await page.unroute("**/internal/v1/locations?*");
  await button(page, "Nochmal versuchen").click();
  await expect(search(page)).toBeFocused();
  await expect(search(page)).toHaveValue("beispiel");
  await expect(hits(page)).toHaveCount(3);
  // A click elsewhere closes them.
  await page.getByRole("heading", { level: 1 }).click();
  await expect(hits(page)).toHaveCount(0);
});

test("leaving with changes or an image on its way asks", async ({ page }) => {
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  await page.route("**/internal/v1/uploads/*/complete", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(`${JANNEGRAM}/new`);
  await files(page).setInputFiles(photo("eins.jpg"));
  await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
  await page.getByRole("link", { name: "Zurück zu Jannegram" }).click();
  const leave = page.getByRole("dialog", { name: "Landmark verlassen?" });
  await expect(leave).toContainText("Die Änderungen an „Neues Landmark“");
  await leave.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(leave).toBeHidden();
  finish();
  await expect(thumbs(page)).toHaveCount(1, { timeout: 20_000 });
  await page.getByRole("link", { name: "Zurück zu Jannegram" }).click();
  await leave.getByRole("button", { name: "Verlassen" }).click();
  await expect(page).toHaveURL(JANNEGRAM);
  await expect(page.getByRole("heading", { name: "Noch keine Landmarks" })).toBeVisible();
});

test("the list on every device, and the modules that lead there", async ({ page }) => {
  test.setTimeout(120_000);
  const long = "Ein Ort mit einem so langen Namen, dass er auf dem iPhone in keine Zeile passt";
  const image = async (alt: string) => ({
    image: await uploadPhoto(page.request),
    alt: both(alt),
  });
  await createLandmark(page, { date: null, images: [await image("a"), await image("b")] });
  await createLandmark(page, { name: both(long), date: "2025-12-30" });
  await createLandmark(page);
  await page.goto(JANNEGRAM);
  // The newest first; without a date last.
  await expect(rows(page)).toHaveText([
    "Beispielsee14.09.2026 · 1 Bild",
    `${long}30.12.2025 · 1 Bild`,
    "Beispielsee2 Bilder",
  ]);
  await onEveryDevice(page, "dashboard-jannegram", "2 Bilder");
  // Also an upright image fills its square and nothing more.
  const thumb = rows(page).first().locator("img");
  await thumb.evaluate((element: HTMLImageElement) => {
    element.src = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="400"/>')}`;
    return element.decode();
  });
  const { width, height } = (await thumb.boundingBox())!;
  expect(height).toBe(width);

  await page.setViewportSize(DEVICES.iphone);
  await page.goto(`${DASHBOARD_URL}/modules`);
  await onEveryDevice(page, "dashboard-modules-landmarks", "3 Landmarks");
  await page.setViewportSize(DEVICES.iphone);
  await rows(page).getByRole("link", { name: "Jannegram" }).click();
  await expect(page).toHaveURL(JANNEGRAM);
  const bar = page.getByRole("navigation", { name: "Navigation" });
  await expect(bar.getByRole("link", { name: "Module" })).toHaveAttribute("aria-current", "page");
});

test("a failed list says so and loads again", async ({ page }) => {
  await page.route("**/internal/v1/landmarks", (route) => route.abort());
  await page.goto(JANNEGRAM);
  await expect(page.getByRole("alert")).toContainText("Die Landmarks ließen sich nicht laden", {
    timeout: 10_000,
  });
  await page.unroute("**/internal/v1/landmarks");
  await button(page, "Nochmal versuchen").click();
  await expect(page.getByRole("heading", { name: "Noch keine Landmarks" })).toBeVisible();
});
