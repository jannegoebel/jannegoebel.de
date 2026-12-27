import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { DASHBOARD_URL } from "../../src/environment.ts";
import { emptyModule, internalApi } from "../../src/internal-api.ts";

// The contact methods in the dashboard. In the user project, alone: they are one shared list.

const CONTACT = `${DASHBOARD_URL}/contact`;
const both = (text: string) => ({ de: text, en: text });

const METHODS = [
  {
    type: "email",
    label: both("E-Mail"),
    url: "mailto:info@example.com",
    icon: ["lucide", "mail"],
  },
  {
    type: "link",
    label: both("LinkedIn"),
    url: "https://www.linkedin.com/in/beispiel",
    icon: ["custom", "linkedin"],
  },
  {
    type: "link",
    label: both("GitHub"),
    url: "https://github.com/beispiel",
    icon: ["simple-icons", "github"],
  },
];

async function createMethods(page: Page) {
  for (const { icon, ...method } of METHODS) {
    const [set, name] = icon;
    await internalApi(page, "post", "/contact-methods", { ...method, icon: { set, name } });
  }
}

const list = (page: Page) => page.getByRole("group", { name: "Kontaktmethoden" });
const toggle = (page: Page, name: string) =>
  list(page).getByRole("button", { name: new RegExp(`^${name}(?! (verschieben|löschen))`) });
const grip = (page: Page, name: string) =>
  page.getByRole("button", { name: `${name} verschieben` });
const textbox = (page: Page, name: string) => page.getByRole("textbox", { name });
const chosen = (page: Page) => page.locator('[data-slot="chosen-icon"]');
const saveButton = (page: Page) => page.getByRole("button", { name: "Speichern", exact: true });
/** As the API has them, whatever the page shows. */
const stored = async (page: Page): Promise<string[]> =>
  (await internalApi(page, "get", "/contact-methods")).map(
    ({ label }: { label: { de: string } }) => label.de,
  );
const shown = (page: Page) =>
  list(page)
    .getByRole("button", { name: /verschieben$/ })
    .evaluateAll((grips) =>
      grips.map((each) => each.getAttribute("aria-label")!.replace(" verschieben", "")),
    );

/** Moves the last of three up by one, with the keyboard; each step waits for what is announced. */
async function moveUp(page: Page, name: string) {
  const live = (text: string) => page.getByText(text, { exact: true });
  // Once the move before is saved the next one can begin.
  await expect(grip(page, name)).toBeEnabled();
  await grip(page, name).focus();
  await page.keyboard.press("Space");
  await expect(live(`${name} auf Position 3 von 3.`)).toBeAttached();
  // dnd-kit listens for the arrows a moment after the pickup; a press before that is lost.
  const up = live(`${name} auf Position 2 von 3.`);
  await expect(async () => {
    if ((await up.count()) === 0) await page.keyboard.press("ArrowUp");
    await expect(up).toBeAttached({ timeout: 500 });
  }).toPass();
  await page.keyboard.press("Space");
}

test.afterEach(({ page }) => emptyModule(page, "/contact-methods"));

test("contact methods: create, check, change, delete", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectBrowserErrors(page);
  await page.goto(CONTACT);
  await onEveryDevice(page, "dashboard-contact-empty", "Noch keine Kontaktmethoden");
  await page.getByRole("button", { name: "Kontaktmethode anlegen" }).click();

  // The icon follows the type and, for a link, the address.
  await expect(chosen(page)).toHaveText("Globe Lucide");
  await textbox(page, "Adresse").fill("https://github.com/beispiel");
  await expect(chosen(page)).toHaveText("GitHub Simple Icons");
  await page.getByRole("combobox", { name: "Typ" }).click();
  await page.getByRole("option", { name: "E-Mail" }).click();
  await expect(chosen(page)).toHaveText("Mail Lucide");

  // The API's rules, before it is asked; the label is needed in both languages.
  await textbox(page, "Label").fill("E-Mail");
  await saveButton(page).click();
  await expect(page.getByText("Das ist keine vollständige E-Mail-Adresse.")).toBeVisible();
  await expect(textbox(page, "E-Mail-Adresse")).toBeFocused();
  await textbox(page, "E-Mail-Adresse").fill("info@example.com");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Englische Fassung fehlt.")).toBeVisible();
  await expect(textbox(page, "Label")).toBeFocused();
  await onEveryDevice(page, "dashboard-contact-invalid", "Englische Fassung fehlt.", {
    reload: false,
  });
  await textbox(page, "Label").fill("Email");
  await saveButton(page).click();
  await expect(page.getByText("„E-Mail“ angelegt")).toBeVisible();
  await expect(toggle(page, "E-Mail")).toHaveText("E-Mailinfo@example.com");
  await expect(page.getByRole("button", { name: "Kontaktmethode anlegen" })).toBeFocused();
  expect((await internalApi(page, "get", "/contact-methods"))[0]).toMatchObject({
    type: "email",
    url: "mailto:info@example.com",
    icon: { set: "lucide", name: "mail" },
  });

  // Another icon, found by keyboard; the row shows it once it is saved.
  await toggle(page, "E-Mail").click();
  const search = page.getByRole("searchbox", { name: "Icon suchen" });
  await search.fill("git");
  await expect(page.getByRole("listbox", { name: "Allgemein · Lucide" })).toBeVisible();
  await onEveryDevice(page, "dashboard-contact-icons", "Marken · Simple Icons", { reload: false });
  await search.press("ArrowDown");
  const brands = page.getByRole("listbox", { name: "Marken · Simple Icons" }).getByRole("option");
  await expect(brands.first()).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(brands.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(brands.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowUp");
  await expect(search).toBeFocused();
  await search.fill("gitxyz");
  await expect(page.getByText("Kein Icon zu „gitxyz“.")).toBeVisible();
  await expect(chosen(page)).toContainText("Simple Icons");
  await saveButton(page).click();
  await expect(page.getByText("„E-Mail“ gespeichert")).toBeVisible();
  await expect(toggle(page, "E-Mail")).toBeFocused();
  expect((await internalApi(page, "get", "/contact-methods"))[0].icon.set).toBe("simple-icons");

  await page.getByRole("button", { name: "E-Mail löschen" }).click();
  const remove = page.getByRole("dialog", { name: "„E-Mail“ löschen?" });
  await expect(remove.getByRole("button", { name: "Abbrechen" })).toBeFocused();
  await remove.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByRole("heading", { name: "Noch keine Kontaktmethoden" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the order: by mouse and by keyboard, saved when dropped", async ({ page }) => {
  await createMethods(page);
  await page.goto(CONTACT);
  await expect.poll(() => shown(page)).toEqual(["E-Mail", "LinkedIn", "GitHub"]);
  await onEveryDevice(page, "dashboard-contact", "LinkedIn");

  const from = (await grip(page, "E-Mail").boundingBox())!;
  const to = (await grip(page, "GitHub").boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 + 4, { steps: 10 });
  await page.mouse.up();
  await expect.poll(() => shown(page)).toEqual(["LinkedIn", "GitHub", "E-Mail"]);
  await expect.poll(() => stored(page)).toEqual(["LinkedIn", "GitHub", "E-Mail"]);

  await moveUp(page, "E-Mail");
  await expect.poll(() => stored(page)).toEqual(["LinkedIn", "E-Mail", "GitHub"]);
  await expect.poll(() => shown(page)).toEqual(["LinkedIn", "E-Mail", "GitHub"]);

  // Made elsewhere in the meantime: the move is refused and the list loads again.
  await internalApi(page, "post", "/contact-methods", {
    type: "phone",
    label: both("Telefon"),
    url: "tel:+4930123456",
    icon: { set: "lucide", name: "phone" },
  });
  await moveUp(page, "GitHub");
  await expect(page.getByText("haben sich inzwischen geändert")).toBeVisible();
  await expect.poll(() => shown(page)).toEqual(["LinkedIn", "E-Mail", "GitHub", "Telefon"]);
});

test("one form at a time, and changes are not lost by accident", async ({ page }) => {
  await createMethods(page);
  await page.goto(CONTACT);
  await toggle(page, "LinkedIn").click();
  await expect(textbox(page, "Adresse")).toHaveValue("https://www.linkedin.com/in/beispiel");
  await onEveryDevice(page, "dashboard-contact-open", "Häufig", { reload: false });
  // Without changes another one opens at once.
  await toggle(page, "GitHub").click();
  await expect(textbox(page, "Adresse")).toHaveValue("https://github.com/beispiel");
  await textbox(page, "Label").fill("Mein GitHub");

  const leave = page.getByRole("dialog", { name: "Kontaktmethode verlassen?" });
  await toggle(page, "LinkedIn").click();
  await expect(leave).toContainText("„GitHub“");
  await leave.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(textbox(page, "Label")).toHaveValue("Mein GitHub");
  await page.getByRole("link", { name: "Profilbilder", exact: true }).last().click();
  await leave.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await expect(page).toHaveURL(CONTACT);

  // Without a network the input stays.
  await page.context().setOffline(true);
  await saveButton(page).click();
  await expect(
    page.getByText("Keine Verbindung. Deine Eingaben bleiben im Formular."),
  ).toBeVisible();
  await expect(textbox(page, "Label")).toHaveValue("Mein GitHub");
  // Saved by keyboard, the focus comes back to the field.
  await textbox(page, "Label").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Keine Verbindung. Deine Eingaben bleiben")).toHaveCount(2);
  await expect(textbox(page, "Label")).toBeFocused();
  await page.context().setOffline(false);

  await toggle(page, "LinkedIn").click();
  await leave.getByRole("button", { name: "Verlassen" }).click();
  await expect(textbox(page, "Label")).toHaveValue("LinkedIn");
  await textbox(page, "Label").fill("Verworfen");
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect(textbox(page, "Label")).toHaveCount(0);
  await expect(toggle(page, "LinkedIn")).toBeFocused();
  expect(await stored(page)).toEqual(["E-Mail", "LinkedIn", "GitHub"]);
});

test("a save that ends late leaves the form opened since alone", async ({ page }) => {
  await createMethods(page);
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  await page.route("**/internal/v1/contact-methods/*", async (route) => {
    if (route.request().method() === "PUT") await held;
    await route.continue();
  });
  await page.goto(CONTACT);
  await toggle(page, "LinkedIn").click();
  await textbox(page, "Label").fill("Mein LinkedIn");
  await saveButton(page).click();
  await expect(page.getByRole("button", { name: "Speichert …" })).toBeDisabled();
  // The form closes with what was sent, so nothing more can be typed.
  await expect(page.locator("form [inert]")).toHaveCount(1);
  await page.locator("#page-label").focus();
  await expect(page.locator("#page-label")).not.toBeFocused();
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await toggle(page, "GitHub").click();
  await textbox(page, "Label").fill("Mein GitHub");
  finish();
  await expect(page.getByText("„Mein LinkedIn“ gespeichert")).toBeVisible();
  await expect(toggle(page, "Mein LinkedIn")).toBeVisible();
  await expect(textbox(page, "Label")).toHaveValue("Mein GitHub");
  await expect(textbox(page, "Label")).toBeFocused();
});
