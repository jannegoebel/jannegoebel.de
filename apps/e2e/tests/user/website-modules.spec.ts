import { expect, type Page, test } from "@playwright/test";
import { collectBrowserErrors } from "../../src/browser-errors.ts";
import { uploadPhoto } from "../../src/dev-image.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { WEBSITE_URL } from "../../src/environment.ts";
import { emptyModule, internalApi } from "../../src/internal-api.ts";
import { expectNoHorizontalOverflow } from "../../src/overflow.ts";

// Resume and contact on the website. In the user project, alone: other tests expect both to be
// empty. Everything in them is made up.

const both = (de: string, en = de) => ({ de, en });
const RESUME = `${WEBSITE_URL}/lebenslauf`;
const CONTACT = `${WEBSITE_URL}/kontakt`;

type Station = {
  kind: "education" | "profession" | "hobby";
  name: string;
  title: { de: string; en: string } | null;
  start: string;
  end: string | null;
  tags?: string[];
  url?: string;
  withLogo?: boolean;
};
const STATIONS: Station[] = [
  {
    kind: "profession",
    name: "beispiel consulting",
    title: both("Softwareentwickler", "Software developer"),
    start: "2023-01",
    end: null,
    tags: ["typescript", "react", "fastify", "mongodb", "docker", "tanstack", "astro"],
    url: "https://example.com/consulting",
    withLogo: true,
  },
  {
    kind: "education",
    name: "hochschule beispielstadt",
    title: both("Informatik (B. Sc.)", "Computer science (B. Sc.)"),
    start: "2021-10",
    end: "2025-02",
    withLogo: true,
  },
  {
    kind: "profession",
    name: "studio beispiel",
    title: both("Werkstudent", "Working student"),
    start: "2021-10",
    end: "2023-12",
  },
  {
    kind: "profession",
    name: "beispiel gmbh",
    title: both("Fachinformatiker für Anwendungsentwicklung", "IT specialist"),
    start: "2018-09",
    end: "2021-07",
    tags: ["java"],
  },
  {
    kind: "hobby",
    name: "eishockey",
    title: both("Spieler", "Player"),
    start: "2019-09",
    end: null,
  },
  { kind: "hobby", name: "fotografie", title: null, start: "2016-05", end: "2016-05" },
];

async function addStations(page: Page, stations: Station[]) {
  const logo = stations.some(({ withLogo }) => withLogo)
    ? await uploadPhoto(page.request, "logo")
    : null;
  for (const { name, url = null, tags = [], withLogo, ...station } of stations) {
    await internalApi(page, "post", "/resume", {
      ...station,
      organization: { name, url },
      tags,
      logo: withLogo ? logo : null,
    });
  }
}

const axis = (page: Page, name: string) => page.getByRole("group", { name });
const bars = (page: Page, name: string) => axis(page, name).getByRole("button");
const stations = (page: Page) => page.getByRole("main").locator("[data-station]");
const shownStations = (page: Page) => stations(page).filter({ visible: true });
const structured = (page: Page) =>
  page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "")));

/** What the dashboard saves arrives with the worker's purge. */
async function openWith(page: Page, url: string, text: string) {
  await expect(async () => {
    await page.goto(url);
    await expect(page.getByRole("main")).toContainText(text, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
}

test.afterEach(async ({ page }) => {
  await emptyModule(page, "/resume");
  await emptyModule(page, "/contact-methods");
  await emptyModule(page, "/profile-images");
});

test("resume: the newest station of each axis, and any other with its bar", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectBrowserErrors(page);
  await addStations(page, STATIONS);
  await openWith(page, RESUME, "Softwareentwickler");
  await expect(page).toHaveTitle("Lebenslauf · janne göbel");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Lebenslauf");
  await expect(
    page
      .getByRole("navigation", { name: "Hauptnavigation" })
      .getByRole("link", { name: "Lebenslauf" }),
  ).toHaveAttribute("aria-current", "page");

  await expect(shownStations(page)).toHaveCount(2);
  await expect(shownStations(page).first()).toContainText("01.2023 – heute");
  await expect(shownStations(page).first()).toContainText("#typescript");
  await expect(shownStations(page).last()).toContainText("@eishockey");
  const organization = shownStations(page).first().getByRole("link");
  await expect(organization).toHaveAccessibleName(/@beispiel consulting/);
  await expect(organization).toHaveAttribute("href", "https://example.com/consulting");

  // Oldest first along the axis; stations at the same time beside each other.
  const work = bars(page, "Beruf und Ausbildung");
  await expect(work).toHaveCount(4);
  await expect(work.first()).toHaveAccessibleName(
    "Fachinformatiker für Anwendungsentwicklung, 09.2018 – 07.2021",
  );
  await expect(work.last()).toHaveAttribute("aria-pressed", "true");
  const boxes = await work.evaluateAll((all) => all.map((bar) => bar.getBoundingClientRect().top));
  expect(new Set(boxes).size, "three lanes").toBe(3);
  await expect(bars(page, "Hobbys").first()).toHaveAccessibleName("fotografie, 05.2016");

  // Another one: only its axis changes. With the keyboard as well.
  await work.first().click();
  await expect(work.first()).toHaveAttribute("aria-pressed", "true");
  await expect(work.last()).toHaveAttribute("aria-pressed", "false");
  await expect(shownStations(page)).toHaveCount(2);
  await expect(shownStations(page).first()).toContainText("@beispiel gmbh");
  await expect(shownStations(page).last()).toContainText("@eishockey");
  await bars(page, "Hobbys").first().focus();
  await page.keyboard.press("Enter");
  await expect(shownStations(page).last()).toContainText("05.2016");
  await expect(shownStations(page).last().getByRole("heading")).toHaveText("@fotografie");

  await onEveryDevice(page, "website-resume", "Softwareentwickler", {
    settled: async () => {
      await expect(shownStations(page).first()).toHaveCSS("opacity", "1");
      await expect(shownStations(page).first().locator("img")).toHaveJSProperty("complete", true);
    },
  });

  // On the phone every bar can be hit, and turned sideways the page scrolls instead of cutting.
  await page.setViewportSize(DEVICES.iphone);
  for (const bar of await work.all()) {
    const box = (await bar.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
    await bar.click();
    await expect(bar).toHaveAttribute("aria-pressed", "true");
  }
  await page.setViewportSize({ width: 874, height: 402 });
  await expectNoHorizontalOverflow(page);
  const main = page.getByRole("main");
  expect(await main.evaluate((box) => box.scrollHeight > box.clientHeight)).toBe(true);
  const cut = await shownStations(page).first().boundingBox();
  const line = await axis(page, "Beruf und Ausbildung").boundingBox();
  expect(cut!.y + cut!.height).toBeLessThanOrEqual(line!.y);

  await page.goto(`${WEBSITE_URL}/en/resume`);
  await expect(shownStations(page).first()).toContainText("01.2023 – today");
  await expect(shownStations(page).first()).toContainText("Software developer");
  expect(errors).toEqual([]);
});

test("resume: stations share a lane unless their bars would touch", async ({ page }) => {
  test.setTimeout(60_000);
  const month = (back: number) => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth() - back, 1))
      .toISOString()
      .slice(0, 7);
  };
  const hobby = { kind: "hobby", title: null } as const;
  await addStations(page, [
    { ...hobby, name: "gerade begonnen", start: month(1), end: null },
    { ...hobby, name: "davor", start: month(24), end: month(15) },
    { ...hobby, name: "lange her", start: month(140), end: month(40) },
    { kind: "education", name: "schule", title: null, start: "2000-02", end: "2013-04" },
  ]);
  await openWith(page, RESUME, "@gerade begonnen");
  const hobbies = bars(page, "Hobbys");
  const boxes = () => hobbies.evaluateAll((all) => all.map((bar) => bar.getBoundingClientRect()));
  const lanes = async () => new Set((await boxes()).map((box) => Math.round(box.top))).size;

  for (const size of [...Object.values(DEVICES), { width: 375, height: 667 }]) {
    await page.setViewportSize(size);
    const all = await boxes();
    for (const [index, a] of all.entries()) {
      for (const b of all.slice(index + 1)) {
        const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        // Where the axis is shorter than the lanes count on, the edges may meet.
        expect(Math.min(across, down), `${size.width}px`).toBeLessThanOrEqual(2);
      }
    }
  }
  await page.setViewportSize(DEVICES.macbook);
  expect(await lanes()).toBe(1);
  await page.setViewportSize(DEVICES.ipad);
  expect(await lanes()).toBe(1);
});

test("resume: a list of all stations without JavaScript and on paper", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await addStations(page, STATIONS);
  await openWith(page, RESUME, "Softwareentwickler");

  const plain = await browser.newContext({ javaScriptEnabled: false });
  const noScript = await plain.newPage();
  await noScript.goto(RESUME);
  await expect(noScript.getByRole("heading", { level: 2 })).toHaveText([
    "Beruf und Ausbildung",
    "Hobbys",
  ]);
  await expect(shownStations(noScript)).toHaveCount(6);
  await expect(noScript.getByRole("heading", { level: 3 })).toHaveText([
    "Softwareentwickler",
    "Informatik (B. Sc.)",
    "Werkstudent",
    "Fachinformatiker für Anwendungsentwicklung",
    "Spieler",
    "@fotografie",
  ]);
  await expect(axis(noScript, "Hobbys")).toBeHidden();
  for (const [device, size] of Object.entries(DEVICES)) {
    await noScript.setViewportSize(size);
    await expect(shownStations(noScript)).toHaveCount(6);
    await noScript.screenshot({
      path: `test-results/screenshots/user/website-resume-list-${device}-light.png`,
    });
  }
  await plain.close();

  // Printed, all of it is on the paper: the shell no longer cuts at the window.
  await page.emulateMedia({ media: "print" });
  await expect(shownStations(page)).toHaveCount(6);
  await expect(page.getByRole("navigation")).toBeHidden();
  await expect(page.locator("footer")).toBeHidden();
  await page.setViewportSize({ width: 794, height: 400 });
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight),
  ).toBe(true);
  await page.setViewportSize({ width: 794, height: 1123 });
  await page.screenshot({
    path: "test-results/screenshots/user/website-resume-print.png",
    fullPage: true,
  });
});

test("contact: a profile image above the contact methods, which are sameAs", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = collectBrowserErrors(page);
  const icon = (set: string, name: string) => ({ set, name });
  for (const method of [
    {
      type: "email",
      label: both("E-Mail", "Email"),
      url: "mailto:info@example.com",
      icon: icon("lucide", "mail"),
    },
    {
      type: "link",
      label: both("LinkedIn"),
      url: "https://example.com/linkedin",
      icon: icon("custom", "linkedin"),
    },
    {
      type: "link",
      label: both("GitHub"),
      url: "https://example.com/github",
      icon: icon("simple-icons", "github"),
    },
    {
      type: "link",
      label: both("Spotify"),
      url: "https://example.com/spotify",
      icon: icon("simple-icons", "spotify"),
    },
    {
      type: "phone",
      label: both("Telefon", "Phone"),
      url: "tel:+4900000000",
      icon: icon("lucide", "phone"),
    },
  ]) {
    await internalApi(page, "post", "/contact-methods", method);
  }
  const main = page.getByRole("main");
  const links = main.getByRole("link");
  await expect(async () => {
    await page.goto(CONTACT);
    await expect(links).toHaveCount(5, { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  // Without a profile image the icons stand alone.
  await expect(main.getByRole("img")).toHaveCount(0);
  await onEveryDevice(page, "website-contact-no-image", "Kontakt", {
    // The icons wrap only where they have to: these five fit into one row everywhere.
    settled: async () => {
      const tops = await links.evaluateAll((all) =>
        all.map((link) => link.getBoundingClientRect().top),
      );
      expect(new Set(tops).size).toBe(1);
    },
  });

  const photos = [
    await uploadPhoto(page.request, "profile-image"),
    await uploadPhoto(page.request, "profile-image"),
  ];
  for (const upload of photos) {
    await internalApi(page, "post", "/profile-images", { upload });
  }
  const portrait = main.getByRole("img", { name: "Porträt von Janne Göbel" });
  await expect(async () => {
    await page.goto(CONTACT);
    await expect(portrait).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  // The server picks one with every call: after a while both were there.
  const seen = new Set<string | null>();
  await expect(async () => {
    await page.reload();
    seen.add(await portrait.getAttribute("src"));
    expect(seen.size).toBe(2);
  }).toPass({ timeout: 20_000, intervals: [0] });
  await onEveryDevice(page, "website-contact", "Kontakt", {
    settled: () => expect(portrait).toHaveJSProperty("complete", true),
  });

  await expect(page).toHaveTitle("Kontakt · janne göbel");
  await expect(
    page.locator("footer").getByRole("link", { name: "Kontakt", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const mail = links.first();
  await expect(mail).toHaveAccessibleName("E-Mail");
  await expect(mail).toHaveAttribute("href", "mailto:info@example.com");
  expect(await mail.getAttribute("rel")).toBeNull();
  const github = main.getByRole("link", { name: /^GitHub/ });
  await expect(github).toHaveAttribute("rel", "me noopener noreferrer");
  await expect(github).toHaveAttribute("target", "_blank");
  const [contact] = await structured(page);
  expect(contact).toMatchObject({
    "@type": "ContactPage",
    url: CONTACT,
    mainEntity: {
      "@id": `${WEBSITE_URL}/#person`,
      sameAs: ["linkedin", "github", "spotify"].map((name) => `https://example.com/${name}`),
    },
  });
  await page.goto(`${WEBSITE_URL}/en/contact`);
  await expect(main.getByRole("link", { name: "Phone", exact: true })).toBeVisible();
  await expect(main.getByRole("img", { name: "Portrait of Janne Göbel" })).toBeVisible();
  expect(errors).toEqual([]);

  // Both tabs are in the sitemap, in both languages.
  const sitemap = await (await page.request.get(`${WEBSITE_URL}/sitemap.xml`)).text();
  for (const path of ["/lebenslauf", "/en/resume", "/kontakt", "/en/contact"])
    expect(sitemap).toContain(`<loc>${WEBSITE_URL}${path}</loc>`);
});
