import { expect, type Locator, type Page, test } from "@playwright/test";
import { PHOTO } from "../../src/dev-image.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL, WEBSITE_URL } from "../../src/environment.ts";
import { markdownIn } from "../../src/markdown.ts";

// The whole way through the surfaces only, as the User goes it: a multiton in the dashboard, a
// subpage with images, published, seen on the website in both languages; a draft only in draft
// mode; a new slug and the old link. The API is asked only to clean up.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const photo = (name: string) => ({ name, mimeType: "image/jpeg", buffer: PHOTO });

/** A field's DE/EN tab; the language holds for every field of the page. */
const language = (page: Page, field: string, tab: "DE" | "EN") =>
  page
    .getByRole("tablist", { name: `${field}: Sprache` })
    .first()
    .getByRole("tab", { name: tab });
const textbox = (scope: Page | Locator, name: string) =>
  scope.getByRole("textbox", { name, exact: true });

/** Fills a localized field in both languages and goes back to German. */
async function fillBoth(page: Page, scope: Page | Locator, name: string, de: string, en: string) {
  await language(page, name, "DE").click();
  await textbox(scope, name).fill(de);
  await language(page, name, "EN").click();
  await textbox(scope, name).fill(en);
  await language(page, name, "DE").click();
}

test("from the collection to the website, through the surfaces only", async ({ page }) => {
  test.setTimeout(240_000);
  const stamp = Date.now().toString(36);
  let collectionId: string | null = null;
  try {
    // A multiton "Projekte" in the dashboard.
    await page.goto(`${DASHBOARD_URL}/`);
    await page
      .getByRole("complementary")
      .getByRole("button", { name: "Collection anlegen" })
      .click();
    const create = page.getByRole("dialog", { name: "Collection anlegen" });
    await create.getByRole("radio", { name: "Multiton" }).check();
    await fillBoth(page, create, "Label", `Projekte ${stamp}`, `Projects ${stamp}`);
    await create.getByRole("button", { name: "Anlegen" }).click();
    await expect(page.getByText(`„Projekte ${stamp}“ angelegt`)).toBeVisible();
    collectionId = /collections\/([0-9a-f]{24})/.exec(page.url())![1]!;

    // A status with one option, on the cards and as the filter; shown in the navigation.
    await page.getByRole("link", { name: "Einstellungen" }).click();
    await page.getByRole("tab", { name: "Eigenschaften" }).click();
    await page.getByRole("button", { name: "Eigenschaft", exact: true }).click();
    const kind = page.getByRole("dialog", { name: "Eigenschaft anlegen" });
    await kind.getByRole("radio", { name: "Auswahl" }).check();
    await kind.getByRole("button", { name: "Weiter" }).click();
    await fillBoth(page, page, "Name", "Status", "Status");
    await page.getByRole("button", { name: "Option", exact: true }).click();
    await textbox(page, "Label der Option 1").fill("live");
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("„Status“ gespeichert")).toBeVisible();
    await page.getByRole("tab", { name: "Liste" }).click();
    await page.getByRole("checkbox", { name: "Status" }).check();
    await page.getByRole("combobox", { name: "Filter" }).click();
    await page.getByRole("option", { name: "Status" }).click();
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert", { exact: true })).toBeVisible();
    await page.getByRole("tab", { name: "Allgemein" }).click();
    await page.getByRole("switch", { name: "In der Navigation sichtbar" }).check();
    await page.getByRole("button", { name: "Speichern" }).click();
    await expect(page.getByText("Gespeichert", { exact: true }).first()).toBeVisible();

    // A subpage with a cover, a teaser and the status.
    await page.getByRole("link", { name: `Zurück zu Projekte ${stamp}` }).click();
    await page.getByRole("button", { name: "Unterseite anlegen" }).first().click();
    const subpage = page.getByRole("dialog", { name: "Unterseite anlegen" });
    await fillBoth(page, subpage, "Titel", "Personal v2", "Personal v2");
    await subpage.getByRole("button", { name: "Anlegen" }).click();
    await expect(page.getByRole("heading", { name: "Personal v2" })).toBeVisible();
    await page.getByRole("tab", { name: "Einstellungen" }).click();
    await page.getByLabel("Titelbild", { exact: true }).setInputFiles(photo("cover.jpg"));
    await expect(page.getByText("1600 × 900").first()).toBeVisible({ timeout: 20_000 });
    await fillBoth(page, page, "Teaser", "Die zweite Version.", "The second version.");
    await page.getByRole("combobox", { name: "Status" }).click();
    await page.getByRole("option", { name: "live" }).click();

    // Markdown with an image, a gallery and the property.
    await page.getByRole("tab", { name: "Inhalt" }).click();
    const addBlock = async (type: string) => {
      await page.getByRole("button", { name: "Block", exact: true }).click();
      const menu = page.getByRole("menu", { name: "Block", exact: true });
      await menu.getByRole("menuitem", { name: type, exact: true }).click();
      await expect(menu).toBeHidden();
    };
    await addBlock("Markdown");
    const markdown = page.getByRole("group", { name: "Markdown, Block 1" });
    await language(page, "Inhalt", "DE").click();
    await textbox(markdown, "Inhalt").fill("Ein Backend, ein Dashboard und eine Website.");
    await markdown.locator('input[type="file"]').setInputFiles(photo("architektur.jpg"));
    await expect(textbox(markdown, "Inhalt")).toHaveText(/upload:/, { timeout: 20_000 });
    const source = await markdownIn(textbox(markdown, "Inhalt"));
    await textbox(markdown, "Inhalt").fill(source.replace("![]", "![Architektur]"));
    await language(page, "Inhalt", "EN").click();
    await textbox(markdown, "Inhalt").fill("A backend, a dashboard and a website.");
    await language(page, "Inhalt", "DE").click();
    await addBlock("Galerie");
    const gallery = page.getByRole("group", { name: "Galerie, Block 2" });
    await gallery.locator('input[type="file"]').setInputFiles([photo("a.jpg"), photo("b.jpg")]);
    await expect(gallery.getByRole("button", { name: /^Bild [12]$/ })).toHaveCount(2, {
      timeout: 20_000,
    });
    for (const number of [1, 2]) {
      await gallery.getByRole("button", { name: `Bild ${number}`, exact: true }).click();
      await fillBoth(
        page,
        gallery,
        `Alt-Text von Bild ${number}`,
        `Bild ${number}`,
        `Image ${number}`,
      );
    }
    await addBlock("Eigenschaft");

    // Published, it is on the website in both languages.
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    await expect(page.getByText("Personal v2 ist jetzt online.")).toBeVisible();
    const overview = `${WEBSITE_URL}/projekte-${stamp}`;
    await expect(async () => {
      await page.goto(overview);
      await expect(page.getByRole("link", { name: /personal v2/i }).first()).toBeAttached({
        timeout: 1_000,
      });
    }).toPass({ timeout: 20_000 });
    await expect(
      page.getByRole("navigation", { name: "Hauptnavigation" }).getByRole("link", {
        name: `Projekte ${stamp}`,
      }),
    ).toHaveAttribute("aria-current", "page");
    await page.goto(`${overview}/personal-v2`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Personal v2");
    await expect(page.getByText("Ein Backend, ein Dashboard und eine Website.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Architektur" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Bild 2 vergrößern" })).toBeVisible();
    await expect(page.locator("main").getByText("live").first()).toBeVisible();
    await page.goto(`${WEBSITE_URL}/en/projects-${stamp}/personal-v2`);
    await expect(page.getByText("A backend, a dashboard and a website.")).toBeVisible();
    await expect(page.getByRole("img", { name: "Image 1" })).toBeAttached();
    await onEveryDevice(page, "website-flow-subpage", "A backend, a dashboard and a website.");

    // A changed draft: in draft mode only, the website stays as it is.
    const editor = `${DASHBOARD_URL}/collections/${collectionId}`;
    await page.goto(editor);
    await page.getByRole("link", { name: "Personal v2" }).click();
    await language(page, "Inhalt", "DE").click();
    await textbox(page.getByRole("group", { name: "Markdown, Block 1" }), "Inhalt").fill(
      "Jetzt auch mit Entwürfen.",
    );
    await page.getByRole("button", { name: "Speichern" }).first().click();
    await expect(page.getByRole("main").getByText("Geändert", { exact: true })).toBeVisible();
    const preview = page.waitForEvent("popup");
    await page.getByRole("button", { name: "Im Web ansehen" }).click();
    const draft = await preview;
    await expect(draft).toHaveURL(`${overview}/personal-v2`);
    await expect(draft.locator("[data-draft-banner]")).toContainText("Entwurf");
    await expect(draft.getByText("Jetzt auch mit Entwürfen.")).toBeVisible();
    const visitor = await page.context().browser()!.newContext();
    const outside = await visitor.newPage();
    await outside.goto(`${overview}/personal-v2`);
    await expect(outside.getByText("Ein Backend, ein Dashboard und eine Website.")).toBeVisible();
    await expect(outside.locator("[data-draft-banner]")).toHaveCount(0);

    // Published, everyone sees it.
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    await expect(page.getByText("Personal v2 ist jetzt online.")).toBeVisible();
    await expect(async () => {
      await outside.reload();
      await expect(outside.getByText("Jetzt auch mit Entwürfen.")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });

    // A new slug: the old link leads to the new one.
    await page.getByRole("tab", { name: "Einstellungen" }).click();
    await language(page, "Slug", "DE").click();
    await textbox(page, "Slug").fill("personal-website");
    await page.getByRole("button", { name: "Veröffentlichen" }).click();
    await expect(page.getByText("Personal v2 ist jetzt online.").first()).toBeVisible();
    await expect(async () => {
      await outside.goto(`${overview}/personal-v2`);
      await expect(outside).toHaveURL(`${overview}/personal-website`, { timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
    await expect(outside.getByText("Jetzt auch mit Entwürfen.")).toBeVisible();
    await visitor.close();
  } finally {
    if (collectionId) {
      const pages = await page.request.get(`${API}/collections/${collectionId}/pages`);
      for (const { id } of pages.ok() ? (await pages.json()).data : []) {
        await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
      }
      await page.request.delete(`${API}/collections/${collectionId}`, { headers: HEADERS });
    }
  }
});
