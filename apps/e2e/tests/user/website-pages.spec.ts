import { expect, type Page, test } from "@playwright/test";
import { uploadPhoto } from "../../src/dev-image.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL, WEBSITE_URL } from "../../src/environment.ts";

// The pages of the collections on the website: a singleton, an overview with filter, tiles and
// strips, and a subpage with its head and blocks. Set up through the API, deleted at the end. In
// the user project, because visible collections change every page's navigation.

const API = `${API_URL}/internal/v1`;
const HEADERS = { origin: DASHBOARD_URL };
const both = (de: string, en = de) => ({ de, en });

async function api(page: Page, method: "post" | "put" | "patch", path: string, data?: object) {
  const response = await page.request[method](`${API}${path}`, { headers: HEADERS, data });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

/** Saves the draft and publishes it. */
async function publish(page: Page, id: string, revision: number, content: object) {
  const saved = await api(page, "put", `/pages/${id}/draft`, { revision, content });
  await api(page, "post", `/pages/${id}/publish`, { revision: saved.revision });
}

test("website: a singleton, an overview with filter and strips, a subpage with its blocks", async ({
  page,
  browser,
}) => {
  test.setTimeout(180_000);
  const stamp = Date.now().toString(36);
  const created: string[] = [];
  try {
    const photo = await uploadPhoto(page.request);

    // A multiton with a status as filter and card property, and a logo as card image.
    const works = await api(page, "post", "/collections", {
      type: "multiton",
      label: both(`Werke ${stamp}`, `Works ${stamp}`),
      slug: both(`werke-${stamp}`, `works-${stamp}`),
    });
    created.push(works.id);
    await api(page, "put", `/collections/${works.id}/properties`, {
      properties: [
        {
          id: "status",
          name: both("Status"),
          type: "select",
          translatable: false,
          options: [
            { id: "live", label: both("live"), color: "red" },
            { id: "planning", label: both("planning"), color: "green-soft" },
            { id: "paused", label: both("paused"), color: "muted" },
          ],
        },
        { id: "logo", name: both("Logo"), type: "image" },
        { id: "url", name: both("Live"), type: "url" },
      ],
    });
    await api(page, "put", `/collections/${works.id}/list-settings`, {
      listSettings: {
        sort: { by: "manual" },
        // The status links the URL without it being chosen, too.
        cardProperties: ["status"],
        // Not chosen: the first image property is the logo.
        cardImage: null,
        filter: "status",
      },
    });
    await api(page, "patch", `/collections/${works.id}`, {
      visible: true,
      description: both(`Woran ich arbeite. ![Werkstatt](upload:${photo})`, "What I work on."),
    });

    // The dashboard names the logo as the card image, and offers no "none".
    await page.goto(`${DASHBOARD_URL}/collections/${works.id}/settings`);
    await page.getByRole("tab", { name: "Eigenschaften" }).click();
    await expect(page.getByRole("main")).toContainText("Bild · Kartenbild");
    await page.getByRole("tab", { name: "Liste" }).click();
    const cardImage = page.getByRole("combobox", { name: "Kartenbild" });
    await expect(cardImage).toContainText("Logo");
    await cardImage.click();
    await expect(page.getByRole("option")).toHaveCount(1);
    await page.keyboard.press("Escape");

    // Six subpages: more than the five strips of a page.
    const subpages: { id: string }[] = [];
    for (let number = 1; number <= 6; number++) {
      const subpage = await api(page, "post", `/collections/${works.id}/pages`, {
        title: both(`Projekt ${number}`, `Project ${number}`),
      });
      subpages.push(subpage);
      const first = number === 1;
      await publish(page, subpage.id, subpage.revision, {
        meta: {
          ...subpage.draft.meta,
          teaser: both("Ein Projekt.", "A project."),
          cover: number === 6 ? null : photo,
        },
        properties: {
          status: number <= 4 ? "live" : "planning",
          ...(first && { logo: photo, url: "https://example.com/" }),
        },
        blocks: first
          ? [
              {
                id: "intro",
                type: "markdown",
                source: both("Die **erste** Version.", "The **first** version."),
              },
              { id: "stack", type: "heading", text: both("Stack"), level: 2 },
              {
                id: "pictures",
                type: "gallery",
                layout: "grid",
                items: [1, 2].map((each) => ({
                  image: photo,
                  alt: both(`Bild ${each}`, `Image ${each}`),
                  caption: both(`Unterschrift ${each}`, `Caption ${each}`),
                })),
              },
              {
                id: "columns",
                type: "columns",
                columns: [
                  [{ id: "left", type: "markdown", source: both("Links.", "Left.") }],
                  [{ id: "right", type: "markdown", source: both("Rechts.", "Right.") }],
                ],
              },
              {
                id: "table",
                type: "table",
                rows: [
                  [both("Bereich", "Area"), both("Technik", "Tech")],
                  [both("API"), both("Fastify")],
                ],
              },
              {
                id: "image",
                type: "image",
                image: photo,
                alt: both("Foto", "Photo"),
                caption: both(""),
                width: "wide",
              },
              { id: "status", type: "property", property: "status" },
              { id: "divider", type: "divider", kind: "line", size: "m" },
              {
                id: "live",
                type: "link-button",
                label: both("Zur Seite", "Visit"),
                url: "https://example.com/",
                style: "accent",
              },
            ]
          : [],
      });
    }

    // A singleton with one block.
    const about = await api(page, "post", "/collections", {
      type: "singleton",
      label: both(`Über ${stamp}`, `About ${stamp}`),
      slug: both(`ueber-${stamp}`, `about-${stamp}`),
    });
    created.push(about.id);
    await api(page, "patch", `/collections/${about.id}`, { visible: true });
    const { pageId } = (await (await page.request.get(`${API}/collections/${about.id}`)).json())
      .data;
    const singleton = (await (await page.request.get(`${API}/pages/${pageId}`)).json()).data;
    await publish(page, singleton.id, singleton.revision, {
      ...singleton.draft,
      meta: { ...singleton.draft.meta, title: both("Über mich", "About me") },
      blocks: [
        { id: "text", type: "markdown", source: both("Ich baue Software.", "I build software.") },
      ],
    });

    // The overview arrives with the worker's purge.
    const overview = `${WEBSITE_URL}/werke-${stamp}`;
    await expect(async () => {
      await page.goto(overview);
      await expect(page.getByText("Woran ich arbeite.")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
    await expect(
      page
        .getByRole("navigation", { name: "Hauptnavigation" })
        .getByRole("link", { name: `Werke ${stamp}` }),
    ).toHaveAttribute("aria-current", "page");
    await expect(page).toHaveTitle(`Werke ${stamp} · janne göbel`);

    // Strips from lg: five on a page, the chevrons turn to the sixth.
    const strips = page.locator("[data-strips]");
    await expect(strips.getByRole("link")).toHaveCount(6);
    const more = strips.getByRole("button", { name: `Weitere Werke ${stamp}` });
    await expect(more).toBeVisible();
    await expect(strips.getByRole("button", { name: `Vorherige Werke ${stamp}` })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    // A strip opens under the pointer and stays open in the gap beside it, until another one opens
    // or the pointer has been gone for a while.
    const strip = (index: number) => strips.locator("[data-strip] > a").nth(index);
    const widthOf = async (index: number) => Math.round((await strip(index).boundingBox())!.width);
    const moveTo = async (index: number, side: "inside" | "after") => {
      const { x, y, width } = (await strip(index).boundingBox())!;
      await page.mouse.move(side === "inside" ? x + width / 2 : x + width + 4, y + 50);
    };
    const closed = await widthOf(0);
    await moveTo(1, "inside");
    await expect.poll(() => widthOf(1)).toBe(closed * 10);
    await moveTo(1, "after");
    await page.waitForTimeout(2_000);
    expect(await widthOf(1)).toBe(closed * 10);
    await moveTo(2, "inside");
    await expect.poll(() => widthOf(2)).toBe(closed * 10);
    await expect.poll(() => widthOf(1)).toBe(closed);
    await page.mouse.move(0, 0);
    await expect.poll(() => widthOf(2)).toBe(closed);

    // One with the focus of the keyboard stays open when the pointer only passes by.
    await page.keyboard.press("Tab");
    await strip(0).focus();
    await expect.poll(() => widthOf(0)).toBe(closed * 10);
    await moveTo(3, "inside");
    await page.mouse.move(0, 0);
    await page.waitForTimeout(2_500);
    expect(await widthOf(0)).toBe(closed * 10);
    await strip(0).blur();
    await expect.poll(() => widthOf(0)).toBe(closed);

    // Turning closes an open one, so the next page starts where it should.
    await moveTo(1, "inside");
    await expect.poll(() => widthOf(1)).toBe(closed * 10);
    await more.click();
    await expect(strips.locator("[data-strips-status]")).toHaveText("Seite 2 von 2");
    await expect(more).toHaveAttribute("aria-disabled", "true");
    await expect(strips.getByRole("link", { name: /Projekt 6/ })).toBeInViewport();
    // Only the first has a logo beside its cover.
    await expect(strips.getByRole("link", { name: /Projekt 1/ }).locator("img")).toHaveCount(2);
    await expect(strips.getByRole("link", { name: /Projekt 2/ }).locator("img")).toHaveCount(1);
    // The first strip's cover loads at once, the others when they are needed.
    await expect(strips.locator("img").first()).toHaveAttribute("loading", "eager");
    await onEveryDevice(page, "website-overview", "Woran ich arbeite.");

    // The filter is a link and works without JavaScript; an old link finds nothing.
    const plain = await browser.newContext({ javaScriptEnabled: false });
    const noScript = await plain.newPage();
    await noScript.goto(overview);
    const filter = noScript.getByRole("navigation", { name: "Nach Status filtern" });
    await expect(filter.getByRole("link")).toHaveText(["Alle", "live", "planning"]);
    await expect(filter.getByRole("link", { name: "Alle" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await filter.getByRole("link", { name: "planning" }).click();
    await expect(noScript).toHaveURL(`${overview}?filter=planning`);
    await expect(filter.getByRole("link", { name: "planning" })).toHaveAttribute(
      "aria-current",
      "true",
    );
    await expect(noScript.locator("[data-strips]").getByRole("link")).toHaveCount(2);
    await expect(noScript).toHaveTitle(`Werke ${stamp}: planning · janne göbel`);
    await noScript.goto(`${overview}?filter=paused`);
    await expect(noScript.getByText(`Keine Werke ${stamp} mit diesem Filter.`)).toBeVisible();
    await noScript.getByRole("link", { name: "Alle zeigen" }).click();
    await expect(noScript).toHaveURL(overview);
    await plain.close();

    // The subpage: cover first and at once, the head, the blocks.
    await page.goto(`${overview}/projekt-1`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Projekt 1");
    const images = page.locator("main img");
    await expect(images.first()).toHaveAttribute("loading", "eager");
    expect(
      await images.evaluateAll((all) => all.slice(1).map((image) => image.getAttribute("loading"))),
    ).not.toContain("eager");
    const status = page
      .locator("header")
      .filter({ hasText: "Projekt 1" })
      .getByRole("link", { name: "live" });
    await expect(status).toHaveAttribute("href", "https://example.com/");
    await expect(page.getByRole("heading", { name: "Stack", level: 2 })).toBeVisible();
    await expect(page.getByRole("table")).toContainText("Fastify");
    await expect(page.getByRole("link", { name: /Zur Seite/ })).toBeVisible();

    // The gallery's lightbox: open, turn, close, back to the image.
    const second = page.getByRole("link", { name: "Bild 2 vergrößern" });
    await page.getByRole("link", { name: "Bild 1 vergrößern" }).click();
    const lightbox = page.getByRole("dialog", { name: "Bild 1 von 2" });
    await expect(lightbox).toBeVisible();
    await expect(lightbox.getByRole("button", { name: "Schließen" })).toBeFocused();
    await expect(lightbox).toContainText("Unterschrift 1");
    await page.keyboard.press("ArrowRight");
    await expect(page.getByRole("dialog", { name: "Bild 2 von 2" })).toContainText("2 / 2");
    // After the last image comes the first, and the other way round.
    await page.getByRole("dialog").getByRole("button", { name: "Nächstes Bild" }).click();
    await expect(page.getByRole("dialog", { name: "Bild 1 von 2" })).toContainText("1 / 2");
    await page.getByRole("dialog").getByRole("button", { name: "Vorheriges Bild" }).click();
    await expect(page.getByRole("dialog", { name: "Bild 2 von 2" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(second).toBeFocused();
    await onEveryDevice(page, "website-subpage", "Projekt 1");

    // The same page in English; the language switch knows the way back.
    await page
      .locator("footer")
      .getByRole("link", { name: /Deutsch/ })
      .click();
    await expect(page).toHaveURL(`${WEBSITE_URL}/en/works-${stamp}/project-1`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Project 1");

    // The singleton, and what is not there.
    await page.goto(`${WEBSITE_URL}/ueber-${stamp}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Über mich");
    await expect(page.getByText("Ich baue Software.")).toBeVisible();
    await onEveryDevice(page, "website-singleton", "Ich baue Software.");
    const missing = await page.goto(`${overview}/gibt-es-nicht`);
    expect(missing?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Seite nicht gefunden" })).toBeVisible();
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");

    // SEO: a subpage's meta, preview and structured data.
    const subpageUrl = `${overview}/projekt-1`;
    await page.goto(subpageUrl);
    const head = page.locator("head");
    await expect(head.locator('link[rel="canonical"]')).toHaveAttribute("href", subpageUrl);
    await expect(head.locator('link[hreflang="en"]')).toHaveAttribute(
      "href",
      `${WEBSITE_URL}/en/works-${stamp}/project-1`,
    );
    await expect(head.locator('link[hreflang="x-default"]')).toHaveAttribute("href", subpageUrl);
    await expect(head.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Ein Projekt.",
    );
    await expect(head.locator('meta[property="og:type"]')).toHaveAttribute("content", "article");
    await expect(head.locator('meta[property="og:image"]')).toHaveAttribute(
      "content",
      /\/og-[0-9a-f]+\.jpg$/,
    );
    await expect(head.locator('meta[name="twitter:card"]')).toHaveAttribute(
      "content",
      "summary_large_image",
    );
    const structured = await head
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "")));
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
      new Date(),
    );
    expect(structured).toEqual([
      expect.objectContaining({
        "@type": "CreativeWork",
        headline: "Projekt 1",
        url: subpageUrl,
        inLanguage: "de",
        description: "Ein Projekt.",
        datePublished: today,
        author: { "@type": "Person", name: "Janne Göbel", url: `${WEBSITE_URL}/` },
      }),
      expect.objectContaining({ "@type": "BreadcrumbList" }),
    ]);
    expect(structured[1].itemListElement.map((item: { item: string }) => item.item)).toEqual([
      `${WEBSITE_URL}/`,
      overview,
      subpageUrl,
    ]);

    // A filtered overview keeps the overview as its canonical; home is the person.
    await page.goto(`${overview}?filter=live`);
    await expect(head.locator('link[rel="canonical"]')).toHaveAttribute("href", overview);
    await expect(head.locator('meta[name="description"]')).toHaveAttribute(
      "content",
      "Woran ich arbeite.",
    );
    await page.goto(`${WEBSITE_URL}/en`);
    const home = await head
      .locator('script[type="application/ld+json"]')
      .evaluateAll((scripts) => scripts.map((script) => JSON.parse(script.textContent ?? "")));
    expect(home.map((data) => data["@type"])).toEqual(["Person", "WebSite"]);
    expect(home[0]).toMatchObject({ name: "Janne Göbel", jobTitle: "Software developer" });

    // A new slug: the old address redirects for good.
    const renamed = subpages[1]!;
    const draft = (await (await page.request.get(`${API}/pages/${renamed.id}`)).json()).data;
    await publish(page, renamed.id, draft.revision, {
      ...draft.draft,
      meta: { ...draft.draft.meta, slug: both("projekt-zwei", "project-two") },
    });
    await expect(async () => {
      const old = await page.request.get(`${overview}/projekt-2?x=1`, { maxRedirects: 0 });
      expect(old.status()).toBe(301);
      expect(old.headers().location).toBe(`/werke-${stamp}/projekt-zwei?x=1`);
    }).toPass({ timeout: 20_000 });

    // The sitemap has exactly the published pages of both collections, in both languages.
    const ours = (xml: string) =>
      [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)]
        .map(([, loc]) => loc!.replace(WEBSITE_URL, ""))
        .filter((path) => path.includes(stamp))
        .sort();
    const expected = [
      `/werke-${stamp}`,
      ...[1, 3, 4, 5, 6].map((number) => `/werke-${stamp}/projekt-${number}`),
      `/werke-${stamp}/projekt-zwei`,
      `/ueber-${stamp}`,
      `/en/works-${stamp}`,
      ...[1, 3, 4, 5, 6].map((number) => `/en/works-${stamp}/project-${number}`),
      `/en/works-${stamp}/project-two`,
      `/en/about-${stamp}`,
    ].sort();
    await expect(async () => {
      const sitemap = await page.request.get(`${WEBSITE_URL}/sitemap.xml`);
      expect(sitemap.headers()["content-type"]).toContain("application/xml");
      const xml = await sitemap.text();
      expect(ours(xml)).toEqual(expected);
      expect(xml).toContain(`<loc>${WEBSITE_URL}/</loc>`);
      expect(xml).toContain(
        `<xhtml:link rel="alternate" hreflang="en" href="${WEBSITE_URL}/en/works-${stamp}/project-1"/>`,
      );
    }).toPass({ timeout: 20_000 });
    const robots = await (await page.request.get(`${WEBSITE_URL}/robots.txt`)).text();
    expect(robots).toContain(`Sitemap: ${WEBSITE_URL}/sitemap.xml`);
    expect(robots).toContain("Disallow: /preview\nDisallow: /dev/");
  } finally {
    for (const id of created) {
      const pages = await page.request.get(`${API}/collections/${id}/pages`);
      for (const { id: pageId } of pages.ok() ? (await pages.json()).data : []) {
        await page.request.delete(`${API}/pages/${pageId}`, { headers: HEADERS });
      }
      await page.request.delete(`${API}/collections/${id}`, { headers: HEADERS });
    }
  }
});
