import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { PHOTO } from "../../src/dev-image.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { save, saveStatus } from "../../src/editor.ts";
import { DASHBOARD_URL } from "../../src/environment.ts";
import { emptyModule, internalApi } from "../../src/internal-api.ts";

// The resume in the dashboard. In the user project, alone: other tests expect it to be empty.

const RESUME = `${DASHBOARD_URL}/resume`;
const both = (text: string) => ({ de: text, en: text });
const ENTRY = {
  kind: "profession",
  organization: { name: "beispiel gmbh", url: null },
  title: both("Fachinformatiker für Anwendungsentwicklung"),
  tags: [],
  logo: null,
  start: "2018-09",
  end: "2021-07",
};

const textbox = (page: Page, name: string) => page.getByRole("textbox", { name });
const saveButton = (page: Page) => page.getByRole("button", { name: "Speichern", exact: true });
const rows = (page: Page) => page.getByRole("main").getByRole("listitem");

async function chooseMonth(page: Page, field: string, month: string, year: string) {
  await page.getByRole("combobox", { name: `${field}: Monat` }).click();
  await page.getByRole("option", { name: month }).click();
  await textbox(page, `${field}: Jahr`).fill(year);
}

test.afterEach(({ page }) => emptyModule(page, "/resume"));

test("an entry: create, check, change, delete", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectBrowserErrors(page);
  await page.goto(RESUME);
  await expect(page.getByRole("heading", { name: "Noch keine Stationen" })).toBeVisible();
  await onEveryDevice(page, "dashboard-resume-empty", "Noch keine Stationen");
  await page.getByRole("link", { name: "Station anlegen" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Neue Station");
  await expect(saveButton(page)).toBeDisabled();

  // Everything is checked before it is sent; the first problem gets the focus, in its language.
  await page.getByRole("radio", { name: "Ausbildung" }).click();
  await textbox(page, "Titel").fill("Informatik (B. Sc.)");
  await textbox(page, "Link").fill("example.com");
  await saveButton(page).click();
  await expect(page.getByText("Englische Fassung fehlt.")).toBeVisible();
  await expect(textbox(page, "Titel")).toBeFocused();
  await expect(textbox(page, "Titel")).toHaveValue("");
  await expect(page.getByText("Bitte ausfüllen.")).toHaveCount(3);
  await expect(page.getByText("Ein Link beginnt mit https://")).toBeVisible();
  await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
  await textbox(page, "Titel").fill("Computer science (B. Sc.)");
  await textbox(page, "Organisation").fill("hochschule beispielstadt");
  await textbox(page, "Link").fill("https://example.com");
  await chooseMonth(page, "Beginn", "Oktober", "2021");
  await chooseMonth(page, "Ende", "Februar", "2020");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByText("Das Ende liegt vor dem Beginn.")).toBeVisible();
  await onEveryDevice(page, "dashboard-resume-invalid", "Das Ende liegt vor dem Beginn.", {
    reload: false,
  });

  // "Until today" takes the end away; tags come with Enter, a comma and leaving the field.
  await page.getByRole("checkbox", { name: "bis heute" }).click();
  await expect(textbox(page, "Ende: Jahr")).toBeDisabled();
  await expect(page.getByText("Das Ende liegt vor dem Beginn.")).toHaveCount(0);
  const tags = page.getByPlaceholder("Tag hinzufügen");
  await tags.fill("typescript");
  await tags.press("Enter");
  await tags.pressSequentially("#react, React,");
  await expect(page.getByRole("button", { name: /entfernen$/ })).toHaveCount(2);
  await tags.fill("java");
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "logo.jpg", mimeType: "image/jpeg", buffer: PHOTO });
  await expect(page.getByText("3 Größen · WebP")).toBeVisible({ timeout: 20_000 });
  await onEveryDevice(page, "dashboard-resume-entry", "3 Größen · WebP", { reload: false });
  await saveButton(page).click();
  await expect(page).toHaveURL(RESUME);
  await expect(page.getByText("„Informatik (B. Sc.)“ angelegt")).toBeVisible();
  await expect(rows(page)).toHaveText([
    /Informatik \(B\. Sc\.\)hochschule beispielstadt · 10\.2021 – heute/,
  ]);
  await expect(rows(page).locator("img")).toHaveAttribute("src", /\/160-[0-9a-f]{32}\.webp$/);

  // Changed, it stays open; a reload shows what was saved.
  await rows(page).getByRole("link").click();
  await expect(saveButton(page)).toBeDisabled();
  await page.getByRole("button", { name: "java entfernen" }).click();
  await expect(tags).toBeFocused();
  await tags.press("Backspace");
  await page.getByRole("checkbox", { name: "bis heute" }).click();
  await chooseMonth(page, "Ende", "Februar", "2025");
  await save(page);
  await expect(saveButton(page)).toBeDisabled();
  await page.reload();
  await expect(textbox(page, "Ende: Jahr")).toHaveValue("2025");
  await expect(page.getByRole("button", { name: /^\w+ entfernen$/ })).toHaveText([""]);
  await expect(page.getByRole("button", { name: "typescript entfernen" })).toBeVisible();

  // Deleting asks, and leads back to the list.
  await page.getByRole("button", { name: "Weitere Aktionen" }).click();
  await page.getByRole("menuitem", { name: "Löschen" }).click();
  const remove = page.getByRole("dialog", { name: "„Informatik (B. Sc.)“ löschen?" });
  await expect(remove).toContainText("verschwindet sofort von der Website");
  await expect(remove.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  const deleted = page.url();
  await remove.getByRole("button", { name: "Löschen" }).click();
  await expect(page).toHaveURL(RESUME);
  await expect(page.getByRole("heading", { name: "Noch keine Stationen" })).toBeVisible();
  await page.goto(deleted);
  await expect(page.getByRole("alert")).toContainText("Diese Station gibt es nicht");
  expect(errors).toEqual([]);
});

test("leaving with changes asks, and nothing is lost without a network", async ({ page }) => {
  const { id } = await internalApi(page, "post", "/resume", ENTRY);
  await page.goto(`${RESUME}/${id}`);
  await textbox(page, "Titel").fill("Softwareentwickler");
  await page.getByRole("link", { name: "Zurück zum Lebenslauf" }).click();
  const leave = page.getByRole("dialog", { name: "Station verlassen?" });
  await expect(leave).toContainText("„Softwareentwickler“");
  await leave.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(leave).toBeHidden();
  await expect(textbox(page, "Titel")).toHaveValue("Softwareentwickler");

  await page.context().setOffline(true);
  await saveButton(page).click();
  await expect(
    page.getByText("Keine Verbindung. Deine Eingaben bleiben im Formular."),
  ).toBeVisible();
  await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
  await expect(textbox(page, "Titel")).toHaveValue("Softwareentwickler");
  await page.context().setOffline(false);

  // Closing the tab asks, too; the browser does that.
  const asked = page.waitForEvent("dialog");
  const closing = page.close({ runBeforeUnload: true });
  const question = await asked;
  expect(question.type()).toBe("beforeunload");
  await question.dismiss();
  await closing;

  await page.getByRole("link", { name: "Zurück zum Lebenslauf" }).click();
  await leave.getByRole("button", { name: "Verlassen" }).click();
  await expect(page).toHaveURL(RESUME);
  await expect(rows(page)).toHaveText([/^Fachinformatiker/]);
  // Saved, it asks nothing.
  await rows(page).getByRole("link").click();
  await textbox(page, "Titel").fill("Softwareentwickler");
  await save(page);
  await page.getByRole("link", { name: "Zurück zum Lebenslauf" }).click();
  await expect(rows(page)).toHaveText([/^Softwareentwickler/]);
});

test("a logo on its way is neither left out nor left behind", async ({ page }) => {
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  await page.route("**/internal/v1/uploads/*/complete", async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(RESUME);
  await page.getByRole("link", { name: "Station anlegen" }).click();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "logo.jpg", mimeType: "image/jpeg", buffer: PHOTO });
  await expect(page.getByText("Varianten werden erstellt")).toBeVisible();

  // Nothing else has changed yet, but leaving would stop the upload.
  await page.getByRole("link", { name: "Zurück zum Lebenslauf" }).click();
  const leave = page.getByRole("dialog", { name: "Station verlassen?" });
  await leave.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(leave).toBeHidden();

  await textbox(page, "Organisation").fill("beispiel gmbh");
  await chooseMonth(page, "Beginn", "Oktober", "2021");
  await page.getByRole("checkbox", { name: "bis heute" }).click();
  await expect(saveButton(page)).toBeDisabled();
  await page.keyboard.press("ControlOrMeta+s");
  await expect(saveStatus(page)).toHaveText("Nicht gespeichert");
  finish();
  await expect(page.getByText("3 Größen · WebP")).toBeVisible({ timeout: 20_000 });
  // A new one leads away once it is saved: until then nothing more can be typed.
  let store = () => {};
  const storing = new Promise<void>((resolve) => (store = resolve));
  await page.route("**/internal/v1/resume", async (route) => {
    if (route.request().method() === "POST") await storing;
    await route.continue();
  });
  const fields = page.locator("[inert]", { hasText: "Organisation" });
  await expect(fields).toHaveCount(0);
  await saveButton(page).click();
  await expect(fields).toHaveCount(1);
  store();
  await expect(page).toHaveURL(RESUME);
  await expect(rows(page).locator("img")).toHaveCount(1);
  expect(await internalApi(page, "get", "/resume")).toHaveLength(1);
});

test("both timelines on every device, and the modules that lead there", async ({ page }) => {
  for (const entry of [
    ENTRY,
    { ...ENTRY, title: both("Softwareentwickler"), start: "2023-01", end: null, tags: ["react"] },
    {
      ...ENTRY,
      kind: "education",
      organization: { name: "Beispielschule", url: null },
      title: null,
    },
    {
      ...ENTRY,
      kind: "hobby",
      organization: { name: "fotografie", url: null },
      title: null,
      start: "2016-05",
      end: "2020-06",
    },
  ]) {
    await internalApi(page, "post", "/resume", entry);
  }
  await page.goto(RESUME);
  // The newest first; without a title the organization takes its place.
  await expect(rows(page)).toHaveText([
    /^Softwareentwicklerbeispiel gmbh · 01\.2023 – heute$/,
    /^(Fachinformatiker|Beispielschule)/,
    /^(Fachinformatiker|Beispielschule)/,
    /^fotografie05\.2016 – 06\.2020$/,
  ]);
  await onEveryDevice(page, "dashboard-resume", "Beruf und Ausbildung");

  await page.setViewportSize(DEVICES.iphone);
  await page.goto(`${DASHBOARD_URL}/modules`);
  await onEveryDevice(page, "dashboard-modules", "4 Stationen");
  await page.setViewportSize(DEVICES.iphone);
  await rows(page).getByRole("link", { name: "Lebenslauf" }).click();
  await expect(page).toHaveURL(RESUME);
  const bar = page.getByRole("navigation", { name: "Navigation" });
  await expect(bar.getByRole("link", { name: "Module" })).toHaveAttribute("aria-current", "page");
});

test("a failed list says so and loads again", async ({ page }) => {
  await page.route("**/internal/v1/resume", (route) => route.abort());
  await page.goto(RESUME);
  await expect(page.getByRole("alert")).toContainText("Die Stationen ließen sich nicht laden", {
    timeout: 10_000,
  });
  await page.unroute("**/internal/v1/resume");
  await page.getByRole("button", { name: "Nochmal versuchen" }).click();
  await expect(page.getByRole("heading", { name: "Noch keine Stationen" })).toBeVisible();
});
