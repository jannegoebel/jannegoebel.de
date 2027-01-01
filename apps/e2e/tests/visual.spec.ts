import { expect, test } from "@playwright/test";
import { collectBrowserErrors } from "../src/browser-errors.ts";
import { SIGNED_OUT } from "../src/client.ts";
import { DASHBOARD_URL, WEBSITE_URL } from "../src/environment.ts";
import { expectNoZoomingFields } from "../src/field-size.ts";
import { expectNoHorizontalOverflow } from "../src/overflow.ts";
import { saveScreenshot } from "../src/screenshot.ts";
import { forEachTheme } from "../src/themes.ts";

// Every page on every device in both themes. A new page needs only a line here. `ready` shows
// that the page has its content, not only its frame.
const PAGES = [
  { name: "website-home-de", url: `${WEBSITE_URL}/`, ready: "Softwareentwickler." },
  { name: "website-home-en", url: `${WEBSITE_URL}/en`, ready: "Software developer." },
  {
    name: "website-resume-empty-de",
    url: `${WEBSITE_URL}/lebenslauf`,
    ready: "Hier ist noch nichts.",
  },
  {
    name: "website-jannegram-empty-de",
    url: `${WEBSITE_URL}/jannegram`,
    ready: "Hier ist noch nichts.",
  },
  {
    name: "website-quiz-empty-de",
    url: `${WEBSITE_URL}/wer-hat-gefragt`,
    ready: "Hier ist noch nichts.",
  },
  {
    name: "website-contact-empty-en",
    url: `${WEBSITE_URL}/en/contact`,
    ready: "Nothing here yet.",
  },
  { name: "website-404-de", url: `${WEBSITE_URL}/gibt-es-nicht`, ready: "Seite nicht gefunden" },
  { name: "website-404-en", url: `${WEBSITE_URL}/en/missing`, ready: "Page not found" },
  { name: "website-dev-image", url: `${WEBSITE_URL}/dev/image`, ready: "Image" },
  // Signed in, the User's language counts; tests/user/ looks at the overview in English.
  { name: "dashboard-overview-de", url: `${DASHBOARD_URL}/`, ready: "Erreichbar" },
  { name: "dashboard-account-de", url: `${DASHBOARD_URL}/account`, ready: "Dieses Gerät" },
  { name: "dashboard-audit-log-de", url: `${DASHBOARD_URL}/audit-log`, ready: "Erfolg" },
  {
    name: "dashboard-contents-de",
    url: `${DASHBOARD_URL}/contents`,
    ready: "Noch keine Collection",
  },
  { name: "dashboard-settings-de", url: `${DASHBOARD_URL}/settings`, ready: "Navigation" },
  { name: "dashboard-navigation-de", url: `${DASHBOARD_URL}/navigation`, ready: "Modul · fest" },
  { name: "dashboard-modules-de", url: `${DASHBOARD_URL}/modules`, ready: "Noch keine Stationen" },
  { name: "dashboard-resume-de", url: `${DASHBOARD_URL}/resume`, ready: "Noch keine Stationen" },
  {
    name: "dashboard-resume-new-de",
    url: `${DASHBOARD_URL}/resume/new`,
    ready: "Obere Zeitachse",
  },
  {
    name: "dashboard-contact-de",
    url: `${DASHBOARD_URL}/contact`,
    ready: "Noch keine Kontaktmethoden",
  },
  {
    name: "dashboard-profile-images-de",
    url: `${DASHBOARD_URL}/profile-images`,
    ready: "Noch keine Bilder. Die Kontaktseite zeigt nur die Icons.",
  },
  {
    name: "dashboard-jannegram-de",
    url: `${DASHBOARD_URL}/jannegram`,
    ready: "Noch keine Landmarks",
  },
  {
    name: "dashboard-jannegram-new-de",
    url: `${DASHBOARD_URL}/jannegram/new`,
    ready: "JPG, PNG, WebP oder AVIF · bis 30 MB",
  },
  { name: "dashboard-quiz-de", url: `${DASHBOARD_URL}/quiz`, ready: "Noch keine Fragen" },
  { name: "dashboard-quiz-new-de", url: `${DASHBOARD_URL}/quiz/new`, ready: "Antworten" },
  {
    name: "dashboard-quiz-import-de",
    url: `${DASHBOARD_URL}/quiz/import`,
    ready: "CSV oder JSON · bis 8 MB · höchstens 2.000 Fragen",
  },
  {
    name: "dashboard-legal-pages-de",
    url: `${DASHBOARD_URL}/legal-pages`,
    ready: "Nie veröffentlicht",
  },
  {
    name: "dashboard-legal-editor-de",
    url: `${DASHBOARD_URL}/legal-pages/imprint`,
    ready: "Impressum",
  },
  {
    name: "dashboard-api-keys-de",
    url: `${DASHBOARD_URL}/api-keys`,
    ready: "Zugriff auf das Public-API",
  },
  // A developer's page in English; the field itself speaks the User's language.
  {
    name: "dashboard-dev-image-field",
    url: `${DASHBOARD_URL}/dev/image-field`,
    // With or without a saved image, the field is there.
    ready: "Cover image",
  },
  {
    name: "dashboard-sign-in-de",
    url: `${DASHBOARD_URL}/sign-in`,
    ready: "Anmelden",
    signedOut: true,
  },
  {
    name: "dashboard-sign-in-en",
    url: `${DASHBOARD_URL}/sign-in`,
    ready: "Sign in",
    locale: "en-US",
    signedOut: true,
  },
  {
    name: "dashboard-request-link-magic",
    url: `${DASHBOARD_URL}/request-link?for=magic`,
    ready: "Ohne Passwort anmelden",
    signedOut: true,
  },
  {
    name: "dashboard-request-link-reset",
    url: `${DASHBOARD_URL}/request-link?for=reset`,
    ready: "Passwort zurücksetzen",
    signedOut: true,
  },
  {
    name: "dashboard-request-link-reset-en",
    url: `${DASHBOARD_URL}/request-link?for=reset`,
    ready: "Reset password",
    locale: "en-US",
    signedOut: true,
  },
  {
    name: "dashboard-404-de",
    url: `${DASHBOARD_URL}/gibt-es-nicht`,
    ready: "Seite nicht gefunden",
  },
];

for (const { name, url, ready, locale = "de-DE", signedOut = false } of PAGES) {
  test.describe(name, () => {
    test.use({ locale, ...(signedOut && SIGNED_OUT) });

    forEachTheme((theme) => {
      test("fits the device", async ({ page }) => {
        const errors = collectBrowserErrors(page);
        const response = await page.goto(url);
        // Some pages hold a text twice, e.g. in a table only shown on wide screens.
        await expect(
          page.getByText(ready, { exact: true }).filter({ visible: true }).first(),
        ).toBeVisible();
        const html = page.locator("html");
        if (theme === "dark") await expect(html).toContainClass("dark");
        else await expect(html).not.toContainClass("dark");

        await expectNoHorizontalOverflow(page);
        await expectNoZoomingFields(page);
        await saveScreenshot(page, `${name}-${theme}`);

        // The browser itself logs a page that is answered with 404.
        const expected = response?.status() === 404 ? [expect.stringContaining("404")] : [];
        expect(errors).toEqual(expected);
      });
    });
  });
}
