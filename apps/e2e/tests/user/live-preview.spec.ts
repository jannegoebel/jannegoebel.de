import { expect, type FrameLocator, type Locator, type Page, test } from "@playwright/test";
import { block, grip, openBlock } from "../../src/blocks.ts";
import { uploadPhoto } from "../../src/dev-image.ts";
import { DEVICES, onEveryDevice } from "../../src/devices.ts";
import { saveStatus } from "../../src/editor.ts";
import { API_URL, DASHBOARD_URL } from "../../src/environment.ts";

// The preview in the page editor: the draft in memory, as the website shows it.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (de: string, en = de) => ({ de, en });
const NAMES = { iphone: "iPhone", ipad: "iPad", macbook: "MacBook", "4k": "4K" } as const;

async function api(page: Page, method: "post" | "put", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

const markdown = (id: string, de: string, en = de) => ({
  id,
  type: "markdown",
  source: both(de, en),
});
const PARAGRAPH =
  "Ein Absatz, der lang genug ist, um auf dem Telefon in mehrere Zeilen zu brechen.";

const blocks = (photo: string, pictures: string[]) => [
  markdown(
    "intro",
    `Ein **Fastify**-Backend und ein [Link](/kontakt).\n\n- Eins\n- Zwei`,
    "English",
  ),
  { id: "stack", type: "heading", text: both("Architektur", "Architecture"), level: 2 },
  {
    id: "image",
    type: "image",
    image: photo,
    alt: both("Ein See", "A lake"),
    caption: both("Unterschrift", "Caption"),
    width: "wide",
  },
  {
    id: "table",
    type: "table",
    rows: [
      [both("Bereich", "Area"), both("Technik", "Stack")],
      [both("API"), both("Fastify")],
    ],
  },
  {
    id: "columns",
    type: "columns",
    columns: [[markdown("left", PARAGRAPH)], [markdown("right", `${PARAGRAPH} ${PARAGRAPH}`)]],
  },
  {
    id: "gallery",
    type: "gallery",
    layout: "grid",
    items: [{ image: photo, alt: both("Ein See", "A lake"), caption: both("") }],
  },
  { id: "status", type: "property", property: "status" },
  { id: "line", type: "divider", kind: "line", size: "m" },
  {
    id: "link",
    type: "link-button",
    label: both("Zur Live-Version", "Live version"),
    url: "https://example.com/",
    style: "accent",
  },
  {
    id: "carousel",
    type: "gallery",
    layout: "carousel",
    items: pictures.map((image, index) => ({
      image,
      alt: both(`Foto ${index + 1}`, `Photo ${index + 1}`),
      caption: both(""),
    })),
  },
];

type Editor = { address: string; path: string };

/** Runs with a subpage that has every block in the editor, and deletes its collection at the end. */
async function withPage(page: Page, run: (editor: Editor) => Promise<void>) {
  const stamp = Date.now().toString(36);
  const photo = await uploadPhoto(page.request);
  const pictures = [photo, await uploadPhoto(page.request), await uploadPhoto(page.request)];
  const collection = await api(page, "post", "/collections", {
    type: "multiton",
    label: both(`Vorschau ${stamp}`),
    slug: both(`vorschau-${stamp}`),
  });
  try {
    await api(page, "put", `/collections/${collection.id}/properties`, {
      properties: [
        {
          id: "status",
          name: both("Status"),
          type: "select",
          translatable: false,
          options: [{ id: "live", label: both("live"), color: "red" }],
        },
      ],
    });
    await api(page, "put", `/collections/${collection.id}/list-settings`, {
      listSettings: { ...collection.listSettings, cardProperties: ["status"] },
    });
    const subpage = await api(page, "post", `/collections/${collection.id}/pages`, {
      title: both("Personal v2"),
    });
    await api(page, "put", `/pages/${subpage.id}/draft`, {
      revision: subpage.revision,
      content: {
        meta: { ...subpage.draft.meta, cover: photo, teaser: both("Teaser") },
        blocks: blocks(photo, pictures),
        properties: { status: "live" },
      },
    });
    await run({
      address: `${DASHBOARD_URL}/collections/${collection.id}/pages/${subpage.id}`,
      path: `/vorschau-${stamp}/personal-v2`,
    });
  } finally {
    await page.context().setOffline(false);
    const pages = await page.request.get(`${API}/collections/${collection.id}/pages`);
    for (const { id } of pages.ok() ? (await pages.json()).data : []) {
      await page.request.delete(`${API}/pages/${id}`, { headers: HEADERS });
    }
    await page.request.delete(`${API}/collections/${collection.id}`, { headers: HEADERS });
  }
}

const preview = (page: Page): FrameLocator =>
  page.frameLocator('iframe[title^="Vorschau der Seite auf"]');
const rowOf = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const device = (page: Page, name: string) => page.getByRole("tab", { name, exact: true });

/** Text and box of everything that shows, relative to the article, and the images' sources. */
const LAYOUT = (article: Element) => {
  const origin = article.getBoundingClientRect();
  return [
    article,
    ...article.querySelectorAll("h1, h2, p, li, a, img, button, th, td, hr, header"),
  ].map((element) => {
    const box = element.getBoundingClientRect();
    const { fontSize, color } = getComputedStyle(element);
    return {
      tag: element.tagName,
      text: element === article ? "" : element.textContent,
      src: element.getAttribute("src"),
      box: [box.x - origin.x, box.y - origin.y, box.width, box.height].map(Math.round),
      fontSize,
      color,
    };
  });
};
const left = (article: Element) => Math.round(article.getBoundingClientRect().x);

test("the preview is what the website shows in draft mode, on every device", async ({ page }) => {
  test.setTimeout(120_000);
  await withPage(page, async ({ address, path }) => {
    const asked: string[] = [];
    page.on("request", (request) => {
      const { pathname } = new URL(request.url());
      if (pathname.startsWith("/internal/v1/uploads")) asked.push(pathname);
    });
    await page.goto(address);
    const article = preview(page).locator("article");
    await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Personal v2");
    // Both images of the page, and those of the fields, in one request.
    expect(asked).toEqual(["/internal/v1/uploads"]);

    const { url } = await api(page, "post", "/preview-tokens", { path });
    const website = await page.context().newPage();
    await website.goto(url);
    for (const [name, size] of Object.entries(DEVICES)) {
      await device(page, NAMES[name as keyof typeof NAMES]).click();
      await expect(page.getByText(`${size.width} × ${size.height}`)).toBeVisible();
      // Media queries answer as on the device, however small the frame is on the screen.
      expect(
        await preview(page)
          .locator("body")
          .evaluate((body) => body.ownerDocument.defaultView!.innerWidth),
      ).toBe(size.width);
      await website.setViewportSize(size);
      const real = website.locator("article");
      await website.evaluate(() => document.fonts.ready);
      expect(await article.evaluate(left), name).toBe(await real.evaluate(left));
      expect(await article.evaluate(LAYOUT), name).toEqual(await real.evaluate(LAYOUT));
    }
    await website.close();

    // The choice stays in this browser.
    await page.reload();
    await expect(page.getByText("3840 × 2160")).toBeVisible();
  });
});

test("typing shows without a reload or a request, in the language of the fields", async ({
  page,
}) => {
  await withPage(page, async ({ address }) => {
    await page.goto(address);
    const body = preview(page).locator("body");
    await expect(preview(page).getByText("Architektur")).toBeVisible();
    await body.evaluate((element) => element.setAttribute("data-same", ""));

    // Without network nothing can come from the API.
    await page.context().setOffline(true);
    const heading = await openBlock(page, "Überschrift, Block 2");
    await heading.getByRole("textbox", { name: "Text" }).fill("Aufbau");
    await expect(preview(page).getByRole("heading", { name: "Aufbau" })).toBeVisible();
    // Half an address cannot be saved, but it shows.
    const link = await openBlock(page, "Link-Button, Block 9");
    await link.getByRole("textbox", { name: "URL" }).fill("https://ja");
    await expect(preview(page).getByRole("link", { name: /Zur Live-Version/ })).toHaveAttribute(
      "href",
      "https://ja",
    );
    await link.getByRole("textbox", { name: "URL" }).fill("https://example.com/");
    await page.context().setOffline(false);

    // One switch for fields and preview, from either side.
    const languages = page.getByRole("tablist", { name: "Vorschau: Sprache" });
    await languages.getByRole("tab", { name: "EN" }).click();
    await expect(preview(page).getByRole("heading", { name: "Architecture" })).toBeVisible();
    await expect(preview(page).locator("html")).toHaveAttribute("lang", "en");
    await expect(link.getByRole("textbox", { name: "Label" })).toHaveValue("Live version");
    await link.getByRole("tab", { name: "DE" }).click();
    await expect(preview(page).getByRole("heading", { name: "Aufbau" })).toBeVisible();

    // The settings change it as well: the title, and a day that is still being typed.
    await page.getByRole("tab", { name: "Einstellungen" }).click();
    await page.getByRole("textbox", { name: "Titel", exact: true }).fill("Personal v3");
    await expect(preview(page).getByRole("heading", { level: 1 })).toHaveText("Personal v3");
    await page.getByLabel("Veröffentlichungsdatum").fill("2026-12-19");
    await expect(preview(page).getByText("19.12.2026")).toBeVisible();
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(preview(page).locator("html")).toContainClass("dark");
    await expect(body).toHaveAttribute("data-same", "");
    await expect(saveStatus(page)).toHaveText("Gespeichert");
  });
});

test("a click in the preview opens the block's form, and an open block comes into view", async ({
  page,
}) => {
  await withPage(page, async ({ address }) => {
    await page.goto(address);
    const outline = (id: string) =>
      preview(page)
        .locator(`[data-block="${id}"] > *`)
        .evaluate((element) => getComputedStyle(element).outlineStyle);
    const scrolled = () =>
      preview(page)
        .locator("body")
        .evaluate((body) => body.ownerDocument.defaultView!.scrollY);

    // From the list into the preview: the last block is out of sight until its form opens.
    const button = preview(page).getByRole("link", { name: /Zur Live-Version/ });
    await expect(button).not.toBeInViewport();
    expect(await scrolled()).toBe(0);
    await openBlock(page, "Link-Button, Block 9");
    await expect(button).toBeInViewport({ ratio: 0.99 });
    expect(await outline("link")).toBe("solid");

    // From the preview into the list. The link leads nowhere, and the page stays where it is.
    const before = await scrolled();
    await preview(page).getByText(PARAGRAPH, { exact: true }).click();
    await expect(rowOf(page, "Markdown, Block 1 in Spalte 1")).toHaveAttribute(
      "aria-expanded",
      "true",
    );
    await expect(rowOf(page, "Link-Button, Block 9")).toHaveAttribute("aria-expanded", "false");
    await expect(block(page, "Markdown, Block 1 in Spalte 1")).toBeFocused();
    expect(await outline("left")).toBe("solid");
    expect(await outline("link")).toBe("none");
    expect(await scrolled()).toBe(before);
    await button.click();
    await expect(rowOf(page, "Link-Button, Block 9")).toHaveAttribute("aria-expanded", "true");
    await preview(page)
      .locator('[data-block="gallery"]')
      .getByRole("link", { name: /vergrößern/i })
      .click();
    await expect(rowOf(page, "Galerie, Block 6")).toHaveAttribute("aria-expanded", "true");
    expect(page.context().pages()).toHaveLength(1);
    await expect(page).toHaveURL(address);

    // From the settings, too.
    await page.getByRole("tab", { name: "Einstellungen" }).click();
    await preview(page).getByRole("link", { name: "Link", exact: true }).click();
    await expect(rowOf(page, "Markdown, Block 1")).toHaveAttribute("aria-expanded", "true");
    await expect(page).toHaveURL(address);

    // Ctrl/Cmd + S works while the preview has the focus.
    const heading = await openBlock(page, "Überschrift, Block 2");
    await heading.getByRole("textbox", { name: "Text" }).fill("Aufbau");
    // Sooner than it would be saved by itself.
    const saving = page.waitForRequest((request) => request.method() === "PUT", { timeout: 1_000 });
    await preview(page).getByRole("heading", { level: 1 }).click();
    await page.keyboard.press("ControlOrMeta+s");
    await saving;
  });
});

/** The one image of a carousel that shows: centered in its track, the others outside. */
async function expectImage(carousel: Locator, number: number, count: number) {
  await expect(carousel.getByText(`${number} / ${count}`)).toBeVisible();
  const off = () =>
    carousel.locator("[data-scroll-x]").evaluate((track, index) => {
      const box = track.getBoundingClientRect();
      const image = track.children[index]!.getBoundingClientRect();
      return [image.left - box.left, image.right - box.right].map(Math.round);
    }, number - 1);
  await expect.poll(off).toEqual([0, 0]);
  await expect(carousel.getByRole("button", { name: "Vorheriges Bild" })).toHaveAttribute(
    "aria-disabled",
    String(number === 1),
  );
  await expect(carousel.getByRole("button", { name: "Nächstes Bild" })).toHaveAttribute(
    "aria-disabled",
    String(number === count),
  );
}

test("a carousel shows one image at a time and turns, in the preview and on the website", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await withPage(page, async ({ address, path }) => {
    const { url } = await api(page, "post", "/preview-tokens", { path });
    const website = await page.context().newPage();
    await website.goto(url);
    await page.goto(address);
    for (const carousel of [
      preview(page).locator("[data-carousel]"),
      website.locator("[data-carousel]"),
    ]) {
      const next = carousel.getByRole("button", { name: "Nächstes Bild" });
      await expectImage(carousel, 1, 3);
      await next.click();
      await expectImage(carousel, 2, 3);
      await next.click();
      await expectImage(carousel, 3, 3);
      // The end is the end. Playwright waits for `aria-disabled` otherwise.
      await next.click({ force: true });
      await expectImage(carousel, 3, 3);
      await carousel.getByRole("button", { name: "Vorheriges Bild" }).click();
      await expectImage(carousel, 2, 3);
      // By hand: the counter follows.
      await carousel.locator("[data-scroll-x]").evaluate((track) => track.scrollTo({ left: 0 }));
      await expectImage(carousel, 1, 3);
      // Two quick clicks are two images, also while the first one still scrolls.
      await next.evaluate((button: HTMLElement) => {
        button.click();
        button.click();
      });
      await expectImage(carousel, 3, 3);
      await carousel.locator("[data-scroll-x]").evaluate((track) => track.scrollTo({ left: 0 }));
      await expectImage(carousel, 1, 3);
    }

    // Turning opens no form, a click on the image does. Fewer images: counter and buttons follow.
    const carousel = preview(page).locator("[data-carousel]");
    const row = rowOf(page, "Galerie, Block 10");
    await expect(row).toHaveAttribute("aria-expanded", "false");
    await carousel.getByRole("button", { name: "Nächstes Bild" }).click();
    await expectImage(carousel, 2, 3);
    await carousel.getByRole("link", { name: "Bild 2 vergrößern" }).click();
    await expect(row).toHaveAttribute("aria-expanded", "true");
    const form = block(page, "Galerie, Block 10");
    await form.getByRole("button", { name: "Bild 3", exact: true }).click();
    await form.getByRole("button", { name: "Entfernen", exact: true }).click();
    await expectImage(carousel, 2, 2);

    // Without JavaScript nothing turns: a scrollbar instead of the buttons.
    const plain = await browser.newContext({
      javaScriptEnabled: false,
      storageState: await page.context().storageState(),
    });
    const noScript = await plain.newPage();
    await noScript.goto(website.url());
    const still = noScript.locator("[data-carousel]");
    await expect(still.getByRole("link")).toHaveCount(3);
    await expect(still.getByRole("button")).toHaveCount(0);
    await expect(still.locator("[data-scroll-x]")).toHaveCSS("scrollbar-width", "auto");
    await plain.close();

    /** Scrolled to the carousel, its first image loaded. */
    const inSight = (carousel: Locator) => async () => {
      const image = carousel.locator("img").first();
      await expect(image).toBeAttached();
      await expect
        .poll(() =>
          image.evaluate((img: HTMLImageElement) => {
            const frame = img.ownerDocument.defaultView!;
            frame.scrollTo({ top: img.ownerDocument.body.scrollHeight, behavior: "instant" });
            return img.complete && img.naturalWidth;
          }),
        )
        .toBeGreaterThan(0);
    };
    await onEveryDevice(website, "website-carousel", "Personal v2", {
      settled: inSight(website.locator("[data-carousel]")),
    });
    await website.close();
    await page.goto(`${address}?tab=preview`);
    await onEveryDevice(page, "dashboard-preview-carousel", "Personal v2", {
      settled: inSight(carousel),
    });
  });
});

test("dragging over the preview does not get stuck in it", async ({ page }) => {
  await withPage(page, async ({ address }) => {
    await page.goto(address);
    await expect(preview(page).getByText("Architektur")).toBeVisible();
    const from = (await grip(page, "Überschrift, Block 2").boundingBox())!;
    const frame = (await page.locator('[data-slot="preview-device"]').boundingBox())!;
    await page.mouse.move(from.x + 10, from.y + 10);
    await page.mouse.down();
    await page.mouse.move(from.x + 30, from.y + 30, { steps: 5 });
    const row = page.locator('[data-slot="dragged-row"]');
    await expect(row).toBeVisible();
    // In one leap: the row is not under the pointer yet, the frame is.
    await page.mouse.move(frame.x + 200, frame.y + 100);
    await expect.poll(async () => (await row.boundingBox())!.x).toBeGreaterThan(from.x + 200);
    await page.mouse.up();
    await expect(row).toBeHidden();
    // Afterwards it takes clicks again.
    await preview(page).getByRole("heading", { name: "Architektur" }).click();
    await expect(rowOf(page, "Überschrift, Block 2")).toHaveAttribute("aria-expanded", "true");
  });
});

test("in a narrow window the preview is a tab", async ({ page }) => {
  test.setTimeout(120_000);
  await withPage(page, async ({ address }) => {
    await page.setViewportSize(DEVICES.iphone);
    await page.goto(address);
    await expect(page.locator("iframe")).toHaveCount(0);
    await page.getByRole("tab", { name: "Vorschau" }).click();
    await expect(page.getByText("402 × 874")).toBeVisible();
    await preview(page).getByRole("heading", { name: "Architektur" }).click();
    await expect(page.getByRole("tab", { name: "Inhalt" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(block(page, "Überschrift, Block 2")).toBeInViewport();
    await expect(rowOf(page, "Überschrift, Block 2")).toHaveAttribute("aria-expanded", "true");

    // Back in the preview the open block is outlined; a wide window shows both.
    await page.getByRole("tab", { name: "Vorschau" }).click();
    await expect(preview(page).getByRole("heading", { name: "Architektur" })).toBeInViewport();
    await page.setViewportSize(DEVICES.macbook);
    await expect(block(page, "Überschrift, Block 2")).toBeVisible();
    await expect(preview(page).getByRole("heading", { name: "Architektur" })).toBeVisible();
    await expect(page.getByRole("tab", { name: "Vorschau" })).toHaveCount(0);

    /** The preview with the images in sight, where there is one. */
    const settled = async () => {
      const shown = page.viewportSize()!.width >= 1150 || page.url().endsWith("tab=preview");
      if (!shown) return;
      const cover = preview(page).locator("article img").first();
      await expect
        .poll(() =>
          cover.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth),
        )
        .toBeGreaterThan(0);
    };
    await page.goto(address);
    const ready = "Zur Live-Version · Akzent";
    await onEveryDevice(page, "dashboard-editor-content", ready, { settled });
    await openBlock(page, "Überschrift, Block 2");
    await onEveryDevice(page, "dashboard-editor-open", ready, { settled, reload: false });
    await page.goto(`${address}?tab=settings`);
    await onEveryDevice(page, "dashboard-editor-settings", "Metadaten", { settled });
    await page.goto(`${address}?tab=preview`);
    await onEveryDevice(page, "dashboard-editor-preview", "Personal v2", { settled });
  });
});
