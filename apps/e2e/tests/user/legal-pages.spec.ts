import { readFile } from "node:fs/promises";
import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { autosaved, notSaved, save, saveStatus } from "../../src/editor.ts";
import { DASHBOARD_URL } from "../../src/environment.ts";
import { expectNoZoomingFields } from "../../src/field-size.ts";
import { internalApi } from "../../src/internal-api.ts";
import { resetLegalPages } from "../../src/legal-pages.ts";
import { give, markdownIn } from "../../src/markdown.ts";

// Imprint and privacy policy in the dashboard. In the user project, alone: there are only these
// two. Every text here is made up; the real ones are never in the repository.

const LIST = `${DASHBOARD_URL}/legal-pages`;
const PRIVACY = `${LIST}/privacy`;

const TEXT = {
  de: `Beispieltext für einen Test.

# 1. Verantwortlich

Erika Beispiel\\
Musterstraße 1\\
12345 Musterstadt

# 2. Aufruf der Website

| Daten | Zweck | Dauer |
| --- | --- | --- |
| IP-Adresse | Auslieferung | Beispielwert |
| Zeitpunkt | Fehlersuche | Beispielwert |

## Deine Rechte

- Auskunft über gespeicherte Daten
- Berichtigung und Löschung`,
  en: "Example text for a test.\n\n# 1. Controller\n\nErika Beispiel",
};
const only = (heading: string) => ({ de: `# ${heading}`, en: `# ${heading} (EN)` });

/** Today where the User is, as a date field holds it; `sv` writes days like that. */
const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(new Date());
const german = (day: string) => day.split("-").reverse().join(".");

/** Two old versions, the second one also what the draft says. */
async function publishTwo(page: Page) {
  let { revision } = await internalApi(page, "get", "/legal-pages/privacy");
  for (const [content, effectiveDate] of [
    [only("Erste Fassung"), "2026-08-14"],
    [only("Zweite Fassung"), "2026-11-01"],
  ] as const) {
    ({ revision } = await internalApi(page, "put", "/legal-pages/privacy/draft", {
      revision,
      content,
    }));
    ({ revision } = await internalApi(page, "post", "/legal-pages/privacy/publish", {
      revision,
      effectiveDate,
    }));
  }
}

const field = (page: Page) => page.getByRole("textbox", { name: "Text", exact: true });
const language = (page: Page, name: "DE" | "EN") =>
  page.getByRole("tablist", { name: "Text: Sprache" }).getByRole("tab", { name });
const publish = (page: Page) => page.getByRole("button", { name: "Veröffentlichen", exact: true });
const preview = (page: Page) => page.frameLocator('iframe[title^="Vorschau der Seite auf"]');
const toggle = (page: Page) => page.getByRole("button", { name: "Versionen", exact: true });
const list = (page: Page) => page.getByRole("list", { name: "Versionen" });
/** 0 is the draft, 1 the latest version. */
const row = (page: Page, index: number) => list(page).getByRole("button").nth(index);
const strip = (page: Page) => page.locator('[data-slot="version-strip"]');
const badge = (page: Page, text: string) =>
  page.getByRole("main").locator('[data-slot="badge"]').filter({ hasText: text }).first();
const open = async (page: Page, action: string) => {
  await page.getByRole("button", { name: "Weitere Aktionen" }).click();
  await page.getByRole("menuitem", { name: action }).click();
};

test.beforeEach(resetLegalPages);
test.afterEach(async ({ page }) => {
  await page.context().setOffline(false);
  await resetLegalPages();
});

test("write a text, fill what is missing, and publish it as of a day", async ({ page }) => {
  test.setTimeout(60_000);
  const errors = collectBrowserErrors(page);
  // The website has neither: the overview says so and leads there.
  await page.goto(DASHBOARD_URL);
  await expect(
    page.getByText("Impressum und Datenschutz fehlen auf der Website", { exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Rechtstexte öffnen" }).click();
  await expect(page).toHaveURL(LIST);
  await expect(page.getByText("Nie veröffentlicht", { exact: true })).toHaveCount(2);
  await page.getByRole("link", { name: /^Datenschutz/ }).click();
  await expect(page).toHaveURL(PRIVACY);
  await expect(badge(page, "Entwurf")).toBeVisible();

  // It saves by itself, and the preview follows; the day is not known yet.
  const saving = autosaved(page);
  await field(page).fill(TEXT.de);
  await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Datenschutz");
  await expect(preview(page).getByText("Stand: beim Veröffentlichen")).toBeVisible();
  await expect(
    preview(page).getByRole("heading", { name: "1. Verantwortlich", level: 2 }),
  ).toBeVisible();
  await expect(preview(page).getByRole("cell", { name: "Auslieferung" })).toBeVisible();
  await saving;
  await expect(saveStatus(page)).toHaveText("Gespeichert");
  // Nothing of it is on the website, so there is no way there.
  await expect(page.getByRole("button", { name: "Im Web ansehen" })).toHaveCount(0);

  // No images: neither a button for them nor one that is dropped.
  await expect(page.getByRole("button", { name: "Bild einfügen" })).toHaveCount(0);
  const bytes = await readFile(new URL("../../fixtures/photo.jpg", import.meta.url));
  await give(field(page), "drop", [{ name: "photo.jpg", bytes }]);
  await expect(page.getByText("Dieser Text zeigt keine Bilder.")).toBeVisible();
  expect(await markdownIn(field(page))).toBe(TEXT.de);

  // One language is not enough, and one with an image neither.
  await publish(page).click();
  const incomplete = page.getByRole("dialog", { name: "Noch nicht vollständig" });
  await expect(incomplete.getByRole("listitem")).toHaveText(/^Text \(EN\)/);
  await incomplete.getByRole("button", { name: "Zum Feld: Text (EN)" }).click();
  await expect(language(page, "EN")).toHaveAttribute("aria-selected", "true");
  await expect(field(page)).toBeFocused();
  await page.keyboard.type("![Logo](https://example.com/logo.png)");
  await expect(page.getByText("Rechtstexte zeigen keine Bilder.")).toBeVisible();
  await publish(page).click();
  await expect(incomplete.getByRole("listitem")).toContainText("Text (EN, enthält ein Bild)");
  await incomplete.getByRole("button", { name: "Schließen" }).click();
  await field(page).fill(TEXT.en);
  await expect(preview(page).getByText("As of: when published")).toBeVisible();

  // The day: today unless another one is chosen, and never one to come.
  await publish(page).click();
  const question = page.getByRole("dialog", { name: "Datenschutz veröffentlichen?" });
  const day = question.getByLabel("Stand");
  const confirm = question.getByRole("button", { name: "Veröffentlichen" });
  await expect(day).toHaveValue(today());
  await day.fill("2099-01-01");
  await expect(question).toContainText("Das Datum liegt in der Zukunft.");
  await expect(confirm).toBeDisabled();
  await day.fill("");
  await expect(question).toContainText("Bitte ausfüllen.");
  await day.fill("2026-12-01");
  await confirm.click();
  await expect(question).toBeHidden();
  await expect(page.getByText("Datenschutz ist jetzt online.")).toBeVisible();
  await expect(badge(page, "Veröffentlicht")).toBeVisible();
  await expect(publish(page)).toBeDisabled();
  await language(page, "DE").click();
  await expect(preview(page).getByText("Stand: 01.12.2026")).toBeVisible();
  await expect(page.getByRole("button", { name: "Im Web ansehen" })).toBeVisible();

  // The next change is a draft again, without a day.
  await field(page).fill(`${TEXT.de}\n- Widerspruch`);
  await expect(badge(page, "Geändert")).toBeVisible();
  await expect(preview(page).getByText("Stand: beim Veröffentlichen")).toBeVisible();
  // Leaving saves first, without a question.
  await page.getByRole("link", { name: "Zurück zu den Rechtstexten" }).click();
  await expect(page).toHaveURL(LIST);
  await expect(page.getByRole("link", { name: /^Datenschutz/ })).toContainText("Stand 01.12.2026");
  await expect(page.getByRole("link", { name: /^Datenschutz/ })).toContainText("Geändert");
  await expect(page.getByText("Das Impressum fehlt auf der Website")).toBeVisible();
  const { draft } = await internalApi(page, "get", "/legal-pages/privacy");
  expect(draft).toEqual({ de: `${TEXT.de}\n- Widerspruch`, en: TEXT.en });
  expect(errors).toEqual([]);
});

test("versions: look at one, restore it, publish it again, and discard a draft", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await publishTwo(page);
  await page.goto(PRIVACY);
  await expect(field(page)).toContainText("Zweite Fassung");
  await field(page).fill("# Dritte Fassung");
  await toggle(page).click();
  await expect(page).toHaveURL(/\?versions=true$/);
  await expect(list(page).getByRole("button")).toHaveCount(3);
  await expect(row(page, 0)).toContainText("nicht veröffentlicht");
  await expect(row(page, 1)).toContainText("Stand 01.11.2026");
  await expect(row(page, 1)).toContainText(`Veröffentlicht am ${german(today())}`);
  await expect(row(page, 2)).toContainText("Stand 14.08.2026");
  await expect(row(page, 2)).toContainText("Erste Version");

  // Each says until when it applied, with its own day in the preview.
  await row(page, 1).click();
  await expect(strip(page)).toContainText("Stand 01.11.2026, gilt aktuell");
  await row(page, 2).click();
  await expect(strip(page)).toContainText("Stand 14.08.2026, galt bis 01.11.2026");
  await expect(preview(page).getByRole("heading", { name: "Erste Fassung" })).toBeVisible();
  await expect(preview(page).getByText("Stand: 14.08.2026")).toBeVisible();
  await expect(publish(page)).toBeDisabled();
  await strip(page).getByRole("button", { name: "Zurück zum Entwurf" }).click();
  await expect(toggle(page)).toBeFocused();
  await expect(preview(page).getByRole("heading", { name: "Dritte Fassung" })).toBeVisible();

  await toggle(page).click();
  await row(page, 2).click();
  await strip(page).getByRole("button", { name: "Als Entwurf wiederherstellen" }).click();
  const question = page.getByRole("dialog", { name: "Version wiederherstellen?" });
  await expect(question).toContainText("die Version mit Stand 14.08.2026 ersetzt");
  await expect(question).toContainText("Unveröffentlichte Änderungen gehen verloren.");
  await question.getByRole("button", { name: "Als Entwurf wiederherstellen" }).click();
  await expect(page.getByText("Version mit Stand 14.08.2026 wiederhergestellt")).toBeVisible();
  await expect(page).toHaveURL(PRIVACY);
  await expect(field(page)).toContainText("Erste Fassung");
  await expect(badge(page, "Geändert")).toBeVisible();

  // Discarding goes back to the last version.
  await open(page, "Entwurf verwerfen");
  const discard = page.getByRole("dialog", { name: "Entwurf verwerfen?" });
  await expect(discard).toContainText("die Version mit Stand 01.11.2026 zurückgesetzt");
  await discard.getByRole("button", { name: "Verwerfen" }).click();
  await expect(field(page)).toContainText("Zweite Fassung");
  await expect(badge(page, "Veröffentlicht")).toBeVisible();

  // A new version cannot be older than the last one, but of the same day.
  await field(page).fill("# Vierte Fassung");
  await save(page);
  await publish(page).click();
  const asked = page.getByRole("dialog", { name: "Datenschutz veröffentlichen?" });
  await expect(asked).toContainText("Letzte Version: 01.11.2026");
  await asked.getByLabel("Stand").fill("2026-10-31");
  await expect(asked).toContainText("Das Datum liegt vor der letzten Version vom 01.11.2026.");
  await expect(asked.getByRole("button", { name: "Veröffentlichen" })).toBeDisabled();
  await asked.getByLabel("Stand").fill("2026-11-01");
  await asked.getByRole("button", { name: "Veröffentlichen" }).click();
  await expect(page.getByText("Datenschutz ist jetzt online.")).toBeVisible();
  await toggle(page).click();
  await expect(list(page).getByRole("button")).toHaveCount(4);
  await expect(row(page, 0)).toContainText("wie veröffentlicht");
});

test("saved elsewhere, without network, and an address that is none", async ({ page }) => {
  test.setTimeout(60_000);
  await publishTwo(page);
  await page.goto(PRIVACY);
  await expect(field(page)).toContainText("Zweite Fassung");
  const { revision } = await internalApi(page, "get", "/legal-pages/privacy");
  await internalApi(page, "put", "/legal-pages/privacy/draft", {
    revision,
    content: only("Aus dem anderen Tab"),
  });
  await field(page).fill("# Von hier");
  await page.keyboard.press("ControlOrMeta+s");
  await expect(page.getByRole("alert").filter({ hasText: "Woanders geändert" })).toBeVisible();
  await expect(publish(page)).toBeDisabled();
  // What was typed here is not lost: it is offered after the reload.
  await page.getByRole("alert").getByRole("button", { name: "Neu laden" }).click();
  await expect(field(page)).toContainText("Aus dem anderen Tab");
  await page.getByRole("alert").getByRole("button", { name: "Wiederherstellen" }).click();
  await expect(field(page)).toContainText("Von hier");
  await save(page);

  await page.context().setOffline(true);
  await field(page).fill("# Ohne Netz");
  await expect(notSaved(page)).toBeVisible();
  await page.getByRole("link", { name: "Zurück zu den Rechtstexten" }).click();
  const leave = page.getByRole("dialog", { name: "Seite verlassen?" });
  await expect(leave).toContainText("Die Änderungen an „Datenschutz“ sind nicht gespeichert.");
  await leave.getByRole("button", { name: "Weiter bearbeiten" }).click();
  await page.context().setOffline(false);
  await expect(saveStatus(page)).toHaveText("Gespeichert");

  await page.goto(`${LIST}/quiz`);
  await expect(page.getByText("Seite nicht gefunden")).toBeVisible();
});

test("on every device: list, editor, versions and questions", async ({ page }) => {
  test.setTimeout(180_000);
  await publishTwo(page);
  const { revision } = await internalApi(page, "get", "/legal-pages/privacy");
  await internalApi(page, "put", "/legal-pages/privacy/draft", { revision, content: TEXT });

  await page.goto(LIST);
  await onEveryDevice(page, "dashboard-legal-pages", "Stand 01.11.2026");
  await page.goto(PRIVACY);
  await onEveryDevice(page, "dashboard-legal-editor", "Datenschutz", {
    settled: async () => {
      await expect(field(page)).toContainText("1. Verantwortlich");
      if (page.viewportSize()!.width < 1150) return;
      await expect(preview(page).getByText("Stand: beim Veröffentlichen")).toBeVisible();
    },
  });
  await page.goto(`${PRIVACY}?versions`);
  await onEveryDevice(page, "dashboard-legal-versions", "Stand 14.08.2026");
  await row(page, 2).click();
  await onEveryDevice(page, "dashboard-legal-version", "Datenschutz", {
    settled: async () => {
      await expect(strip(page)).toContainText("galt bis 01.11.2026");
      await expect(preview(page).getByRole("heading", { name: "Erste Fassung" })).toBeVisible();
    },
  });

  // On the phone: a text of its own size, the preview as a tab, and versions in the menu.
  await page.goto(PRIVACY);
  await page.setViewportSize(DEVICES.iphone);
  await expect(field(page)).toBeVisible();
  await expectNoZoomingFields(page);
  await page.getByRole("tab", { name: "Vorschau" }).click();
  await expect(page).toHaveURL(`${PRIVACY}?tab=preview`);
  await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Datenschutz");
  await open(page, "Versionen");
  await expect(list(page)).toBeVisible();
  await row(page, 0).click();
  await expect(preview(page).getByRole("heading", { level: 1 })).toBeVisible();

  const settled = () => expect(page.getByRole("dialog")).toHaveCSS("opacity", "1");
  await publish(page).click();
  await onEveryDevice(page, "dashboard-legal-publish", "Datenschutz veröffentlichen?", {
    reload: false,
    settled,
  });
});
