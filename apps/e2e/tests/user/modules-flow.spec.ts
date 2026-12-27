import { type Browser, expect, type Locator, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { SIGNED_OUT } from "../../src/client.ts";
import { PHOTO, uploadPhoto } from "../../src/dev-image.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { save } from "../../src/editor.ts";
import { DASHBOARD_URL, S3_URL, SIGNED_IN, WEBSITE_URL } from "../../src/environment.ts";
import { emptyModule, emptyQuiz, internalApi } from "../../src/internal-api.ts";
import { resetLegalPages } from "../../src/legal-pages.ts";

// Resume, contact, profile images and legal texts the whole way, as the User goes it: filled in the
// dashboard, seen on the website by someone who is not signed in, then changed on a phone. The API
// is asked only to clean up. Everything in here is made up.

const photo = (name: string) => ({ name, mimeType: "image/jpeg", buffer: PHOTO });
const both = (de: string, en = de) => ({ de, en });

/** Labels of fields that can stay empty end with "optional". */
const textbox = (page: Page, name: string) =>
  page.getByRole("textbox", { name: new RegExp(`^${name}( ?optional)?$`) });
const button = (scope: Page | Locator, name: string) =>
  scope.getByRole("button", { name, exact: true });
const sidebar = (page: Page, name: string) =>
  page
    .getByRole("complementary", { name: "Navigation" })
    .getByRole("link", { name, exact: true })
    .click();
const toast = (page: Page, text: string) => expect(page.getByText(text)).toBeVisible();

/** A field in both languages; the language holds for every field of the page. */
async function fillBoth(page: Page, name: string, { de, en }: { de: string; en: string }) {
  const language = (tab: "DE" | "EN") =>
    page.getByRole("tablist", { name: `${name}: Sprache` }).getByRole("tab", { name: tab });
  await language("DE").click();
  await textbox(page, name).fill(de);
  await language("EN").click();
  await textbox(page, name).fill(en);
  await language("DE").click();
}

async function chooseMonth(page: Page, field: string, month: string, year: string) {
  await page.getByRole("combobox", { name: `${field}: Monat` }).click();
  await page.getByRole("option", { name: month }).click();
  await textbox(page, `${field}: Jahr`).fill(year);
}

/** Writes a legal text and publishes it as of today, from and back to the list. */
async function publishText(page: Page, name: string, text: { de: string; en: string }) {
  await page.getByRole("link", { name: new RegExp(`^${name}`) }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await fillBoth(page, "Text", text);
  await save(page);
  await button(page, "Veröffentlichen").click();
  const question = page.getByRole("dialog", { name: `${name} veröffentlichen?` });
  await button(question, "Veröffentlichen").click();
  await toast(page, `${name} ist jetzt online.`);
  await page.getByRole("link", { name: "Zurück zu den Rechtstexten" }).click();
}

/** Someone who only visits the website, and every host their browser asks. */
async function visit(browser: Browser) {
  const context = await browser.newContext({ ...SIGNED_OUT, viewport: DEVICES.macbook });
  const page = await context.newPage();
  const hosts = new Set<string>();
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http")) hosts.add(url.origin);
  });
  return { page, hosts, errors: collectBrowserErrors(page), close: () => context.close() };
}

/** What the dashboard saves arrives with the worker's purge, two seconds after the last change. */
const arrives = (check: () => Promise<void>) => expect(check).toPass({ timeout: 20_000 });

const main = (page: Page) => page.getByRole("main");
const station = (page: Page) => main(page).locator("[data-station]").filter({ visible: true });
const tabs = (page: Page) => page.locator("header [data-entry]");
const footer = (page: Page) => page.locator("footer");
const follow = (page: Page, name: string) =>
  footer(page).getByRole("link", { name, exact: true }).click();
const loaded = (image: Locator) => expect(image).toHaveJSProperty("complete", true);

/** Loads the navigation as it is, so that a test can put it back. */
const navigation = async (page: Page): Promise<{ entries: { key: string; visible: boolean }[] }> =>
  internalApi(page, "get", "/navigation");

async function cleanUp(page: Page) {
  await emptyModule(page, "/resume");
  await emptyModule(page, "/contact-methods");
  await emptyModule(page, "/profile-images");
  await emptyModule(page, "/landmarks");
  await emptyQuiz(page);
  await resetLegalPages();
}

test.beforeEach(resetLegalPages);
test.afterEach(({ page }) => cleanUp(page));

test("from the dashboard to the website, and changed on the phone", async ({ page, browser }) => {
  test.setTimeout(300_000);
  const errors = collectBrowserErrors(page);
  const before = await navigation(page);
  const visitor = await visit(browser);
  const site = visitor.page;
  try {
    // Two stations: a job with everything, a hobby with only what it needs.
    await page.goto(DASHBOARD_URL);
    await sidebar(page, "Lebenslauf");
    await page.getByRole("link", { name: "Station anlegen" }).click();
    await page.getByRole("radio", { name: "Beruf" }).click();
    await fillBoth(page, "Titel", both("Softwareentwickler", "Software developer"));
    await textbox(page, "Organisation").fill("beispiel gmbh");
    await textbox(page, "Link").fill("https://example.com/beispiel");
    await chooseMonth(page, "Beginn", "Oktober", "2021");
    await page.getByRole("checkbox", { name: "bis heute" }).click();
    await page.getByPlaceholder("Tag hinzufügen").fill("typescript");
    await page.keyboard.press("Enter");
    await page.locator('input[type="file"]').setInputFiles(photo("logo.jpg"));
    await expect(page.getByText("3 Größen · WebP")).toBeVisible({ timeout: 20_000 });
    await button(page, "Speichern").click();
    await toast(page, "„Softwareentwickler“ angelegt");
    await page.getByRole("link", { name: "Station anlegen" }).click();
    await page.getByRole("radio", { name: "Hobby" }).click();
    await textbox(page, "Organisation").fill("eishockey");
    await chooseMonth(page, "Beginn", "September", "2019");
    await chooseMonth(page, "Ende", "Mai", "2024");
    await button(page, "Speichern").click();
    await toast(page, "„eishockey“ angelegt");

    // Two contact methods, the second one dragged to the front, and an image above them.
    await sidebar(page, "Kontakt");
    await button(page, "Kontaktmethode anlegen").click();
    await textbox(page, "Adresse").fill("https://github.com/beispiel");
    await fillBoth(page, "Label", both("GitHub"));
    await button(page, "Speichern").click();
    await toast(page, "„GitHub“ angelegt");
    await button(page, "Kontaktmethode anlegen").click();
    await page.getByRole("combobox", { name: "Typ" }).click();
    await page.getByRole("option", { name: "E-Mail" }).click();
    await textbox(page, "E-Mail-Adresse").fill("info@example.com");
    await fillBoth(page, "Label", both("E-Mail", "Email"));
    await button(page, "Speichern").click();
    await toast(page, "„E-Mail“ angelegt");
    const grips = page.getByRole("button", { name: /verschieben$/ });
    await expect(grips).toHaveCount(2);
    const from = (await button(page, "E-Mail verschieben").boundingBox())!;
    const to = (await button(page, "GitHub verschieben").boundingBox())!;
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2 - 4, { steps: 10 });
    await page.mouse.up();
    await expect(grips.first()).toHaveAccessibleName("E-Mail verschieben");
    await expect(grips.first()).toBeEnabled();
    await sidebar(page, "Profilbilder");
    await page.locator('input[type="file"]').setInputFiles(photo("portrait.jpg"));
    await expect(page.getByRole("button", { name: /^Löschen: / })).toHaveCount(1, {
      timeout: 20_000,
    });

    // The website asks for both legal texts until they are published.
    await sidebar(page, "Übersicht");
    await page.getByRole("link", { name: "Rechtstexte öffnen" }).click();
    await publishText(
      page,
      "Impressum",
      both("Erika Beispiel\\\nMusterstraße 1", "Erika Beispiel, Germany"),
    );
    await publishText(
      page,
      "Datenschutz",
      both("# 1. Verantwortlich\n\nErste Fassung.", "# 1. Controller\n\nFirst version."),
    );
    await sidebar(page, "Übersicht");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Übersicht");
    await expect(page.getByRole("link", { name: "Rechtstexte öffnen" })).toHaveCount(0);

    // Jannegram has no page yet, so its tab is hidden.
    await sidebar(page, "Navigation");
    const jannegram = page.getByRole("switch", { name: "Jannegram sichtbar" });
    await expect(jannegram).toBeChecked();
    await jannegram.click();
    await expect(jannegram).toBeEnabled();
    await expect(jannegram).not.toBeChecked();

    // A visitor starts at home; every link of the page leads to something.
    await arrives(async () => {
      await site.goto(WEBSITE_URL);
      await expect(tabs(site)).toHaveText(["Lebenslauf"], { timeout: 1_000 });
      await expect(footer(site).locator("[data-entry]")).toHaveText(
        ["Impressum", "Datenschutz", "Kontakt"],
        { timeout: 1_000 },
      );
    });
    for (const link of await site.locator("header a, footer a").all()) {
      const path = (await link.getAttribute("href"))!;
      expect((await site.request.get(`${WEBSITE_URL}${path}`)).status(), path).toBe(200);
    }
    await onEveryDevice(site, "website-flow-home-de", "Softwareentwickler.");
    await tabs(site).getByText("Lebenslauf").click();
    await expect(station(site)).toHaveCount(2);
    await expect(station(site).first()).toContainText("10.2021 – heute");
    await expect(station(site).first()).toContainText("#typescript");
    await expect(station(site).last()).toContainText("09.2019 – 05.2024");
    // They fade in after every load.
    const stationsShown = async () => {
      for (const each of await station(site).all()) await expect(each).toHaveCSS("opacity", "1");
      await loaded(station(site).first().locator("img"));
    };
    await onEveryDevice(site, "website-flow-resume-de", "Softwareentwickler", {
      settled: stationsShown,
    });
    await follow(site, "Kontakt");
    const methods = main(site).getByRole("link");
    await expect(methods).toHaveCount(2);
    await expect(methods.first()).toHaveAccessibleName("E-Mail");
    await expect(methods.last()).toHaveAttribute("href", "https://github.com/beispiel");
    await onEveryDevice(site, "website-flow-contact-de", "Kontakt", {
      settled: () => loaded(main(site).getByRole("img", { name: "Porträt von Janne Göbel" })),
    });
    await follow(site, "Impressum");
    await expect(main(site)).toContainText("Musterstraße 1");
    await onEveryDevice(site, "website-flow-imprint-de", "Impressum");
    await follow(site, "Datenschutz");
    await expect(main(site)).toContainText("Erste Fassung.");

    // The same in English, over the switch in the footer: it stays on the page.
    await footer(site).getByRole("link", { name: "Zu Englisch wechseln" }).click();
    await expect(site).toHaveURL(`${WEBSITE_URL}/en/privacy`);
    await expect(main(site)).toContainText("First version.");
    await onEveryDevice(site, "website-flow-privacy-en", "1. Controller");
    await follow(site, "Imprint");
    await expect(main(site)).toContainText("Erika Beispiel, Germany");
    await follow(site, "Contact");
    await expect(methods.first()).toHaveAccessibleName("Email");
    await onEveryDevice(site, "website-flow-contact-en", "Contact", {
      settled: () => loaded(main(site).getByRole("img", { name: "Portrait of Janne Göbel" })),
    });
    await tabs(site).getByText("Resume").click();
    await expect(station(site).first()).toContainText("10.2021 – today");
    await onEveryDevice(site, "website-flow-resume-en", "Software developer", {
      settled: stationsShown,
    });
    await site.getByRole("link", { name: "Home", exact: true }).click();
    await expect(site).toHaveURL(`${WEBSITE_URL}/en`);
    await onEveryDevice(site, "website-flow-home-en", "Software developer.");

    // Later, on the phone: over the bottom bar and the list of modules.
    const pocket = await browser.newContext({
      storageState: SIGNED_IN,
      viewport: DEVICES.iphone,
      isMobile: true,
      hasTouch: true,
    });
    const phone = await pocket.newPage();
    const phoneErrors = collectBrowserErrors(phone);
    const bar = phone.getByRole("navigation", { name: "Navigation" });
    const module = async (name: string) => {
      await bar.getByRole("link", { name: "Module", exact: true }).tap();
      await main(phone)
        .getByRole("link", { name: new RegExp(`^${name}`) })
        .tap();
    };
    await phone.goto(DASHBOARD_URL);
    await module("Lebenslauf");
    await main(phone)
      .getByRole("link", { name: /^Softwareentwickler/ })
      .tap();
    await textbox(phone, "Titel").fill("Leitender Entwickler");
    await button(phone, "Speichern").tap();
    await toast(phone, "Gespeichert");
    await module("Kontakt");
    await button(phone, "GitHub löschen").tap();
    await button(phone.getByRole("dialog", { name: "„GitHub“ löschen?" }), "Löschen").tap();
    await toast(phone, "„GitHub“ gelöscht");
    await module("Profilbilder");
    await phone.getByRole("button", { name: /^Löschen: / }).tap();
    await button(phone.getByRole("dialog", { name: "Profilbild löschen?" }), "Löschen").tap();
    await toast(phone, "Profilbild gelöscht");
    await module("Rechtstexte");
    await publishText(
      phone,
      "Datenschutz",
      both("# 1. Verantwortlich\n\nZweite Fassung.", "# 1. Controller\n\nSecond version."),
    );

    await arrives(async () => {
      await site.goto(`${WEBSITE_URL}/datenschutz`);
      await expect(main(site)).toContainText("Zweite Fassung.", { timeout: 1_000 });
    });
    await site.goto(`${WEBSITE_URL}/lebenslauf`);
    await expect(station(site).first()).toContainText("Leitender Entwickler");
    await follow(site, "Kontakt");
    await expect(methods).toHaveCount(1);
    await expect(main(site).getByRole("img")).toHaveCount(0);
    // The first version is still there, only not on the website.
    await main(phone)
      .getByRole("link", { name: /^Datenschutz/ })
      .tap();
    await button(phone, "Weitere Aktionen").tap();
    await phone.getByRole("menuitem", { name: "Versionen" }).tap();
    const versions = phone.getByRole("list", { name: "Versionen" });
    await expect(versions.getByRole("button")).toHaveCount(3);

    // Hidden, the resume is gone: from the navigation, by its address and for search engines.
    expect(visitor.errors).toEqual([]);
    await page.reload();
    const resume = page.getByRole("switch", { name: "Lebenslauf sichtbar" });
    await resume.click();
    await expect(resume).toBeEnabled();
    await expect(resume).not.toBeChecked();
    await arrives(async () => {
      const answer = await site.goto(`${WEBSITE_URL}/lebenslauf`);
      expect(answer?.status()).toBe(404);
    });
    await expect(tabs(site)).toHaveCount(0);
    const sitemap = await (await site.request.get(`${WEBSITE_URL}/sitemap.xml`)).text();
    expect(sitemap).toContain(`<loc>${WEBSITE_URL}/kontakt</loc>`);
    expect(sitemap).not.toContain("lebenslauf");

    // Nothing the website shows comes from elsewhere.
    expect([...visitor.hosts].sort()).toEqual([WEBSITE_URL, S3_URL].sort());
    expect([...errors, ...phoneErrors]).toEqual([]);
    await pocket.close();
  } finally {
    await visitor.close();
    await internalApi(page, "put", "/navigation", {
      entries: before.entries.map(({ key, visible }) => ({ kind: "module", key, visible })),
    });
  }
});

test("the dashboard's pages in English, on every device", async ({ page }) => {
  test.setTimeout(300_000);
  // Made through the API; the test above goes the way through the pages.
  const logo = await uploadPhoto(page.request, "logo");
  const upload = await uploadPhoto(page.request, "profile-image");
  const { id } = await internalApi(page, "post", "/resume", {
    kind: "profession",
    organization: { name: "beispiel gmbh", url: "https://example.com" },
    title: both("Fachinformatiker für Anwendungsentwicklung", "IT specialist for development"),
    tags: ["typescript"],
    logo,
    start: "2018-09",
    end: null,
  });
  await internalApi(page, "post", "/profile-images", { upload });
  const landmark = await internalApi(page, "post", "/landmarks", {
    name: both("Beispielsee", "Example lake"),
    location: {
      label: "Beispielsee",
      street: null,
      postcode: null,
      city: null,
      countryCode: "CH",
      coordinates: { latitude: 47.6, longitude: 9.4 },
      providerId: "osm:N2",
    },
    date: "2026-09-14",
    tags: ["see"],
    images: [{ image: await uploadPhoto(page.request), alt: both("Ufer", "Shore") }],
  });
  const question = await internalApi(page, "post", "/quiz/questions", {
    kind: "obligatory",
    correct: "all",
    question: both("Frage 1", "Question 1"),
    answers: ["A", "B", "C", "D"].map((letter) => both(`Antwort ${letter}`, `Answer ${letter}`)),
  });
  await internalApi(page, "post", "/contact-methods", {
    type: "email",
    label: both("E-Mail", "Email"),
    url: "mailto:info@example.com",
    icon: { set: "lucide", name: "mail" },
  });
  const { revision } = await internalApi(page, "put", "/legal-pages/privacy/draft", {
    revision: 0,
    content: both("# 1. Verantwortlich", "# 1. Controller"),
  });
  await internalApi(page, "post", "/legal-pages/privacy/publish", {
    revision,
    effectiveDate: "2026-11-01",
  });
  await internalApi(page, "patch", "/me", { language: "en" });
  try {
    const IMAGES_TEXT =
      "The contact page shows a random one on each visit, the dashboard one at the top of the sidebar.";
    const open = async (path: string, name: string, ready: string) => {
      await page.goto(`${DASHBOARD_URL}${path}`);
      await onEveryDevice(page, `dashboard-${name}-en`, ready);
    };
    await open("/modules", "modules", "1 entry");
    await open("/resume", "resume", "Work and education");
    await open(`/resume/${id}`, "resume-entry", "Upper timeline");
    await open("/profile-images", "profile-images", IMAGES_TEXT);
    await open("/jannegram", "jannegram", "14 Sept 2026 · 1 image");
    await open(`/jannegram/${landmark.id}`, "landmark", "Beispielsee, Switzerland");
    await open("/quiz", "quiz", "1 of 15 questions");
    await open(`/quiz/${question.id}`, "quiz-question", "All answers are right");
    await open("/quiz/import", "quiz-import", "CSV or JSON · up to 1 MB · at most 2,000 questions");
    await page.locator('input[type="file"]').setInputFiles({
      name: "questions.json",
      mimeType: "application/json",
      buffer: Buffer.from('[{ "kind": "normal", "question_de": "Frage 2" }]'),
    });
    await onEveryDevice(page, "dashboard-quiz-import-checked-en", "0 valid", { reload: false });
    await open("/navigation", "navigation", "Module · fixed");
    await open("/legal-pages", "legal-pages", "Never published");
    await open("/legal-pages/privacy?versions", "legal-versions", "Privacy");
    await page.goto(`${DASHBOARD_URL}/contact`);
    await page
      .getByRole("group", { name: "Contact methods" })
      .getByRole("button", { name: /info@example\.com$/ })
      .click();
    await onEveryDevice(page, "dashboard-contact-open-en", "Icon", { reload: false });
  } finally {
    await internalApi(page, "patch", "/me", { language: "de" });
  }
});
