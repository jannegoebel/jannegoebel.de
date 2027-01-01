import { dayOf, type SingletonMeta, type SubpageMeta } from "@jg/content";
import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  type PageContext,
  pageUploads,
  resolvePageContent,
  type ShownProperty,
  shownProperties,
  type StoredPage,
  subpageDay,
} from "../src/page/resolve.ts";
import { PageView, type ShownPage } from "../src/render.tsx";
import type { ResolvedBlock } from "../src/schema.ts";
import { DEFINITIONS, empty, GONE, IMAGES, LAKE, LOGO, t } from "./fixtures.ts";

const SITE = "https://jannegoebel.de";
const singletonMeta: SingletonMeta = {
  title: t("Über", "About"),
  seoTitle: empty,
  seoDescription: empty,
  ogImage: null,
};
const subpageMeta: SubpageMeta = {
  ...singletonMeta,
  slug: t("see", "lake"),
  teaser: t("Ein See.", "A lake."),
  cover: LAKE,
  publishedAt: null,
};
const VALUES = { status: "live", role: t("Entwicklung", "Development"), logo: LOGO };
const subpage = (changes: Partial<StoredPage> = {}): StoredPage => ({
  meta: subpageMeta,
  blocks: [{ id: "p", type: "property", property: "status" }],
  properties: VALUES,
  ...changes,
});
const context = (changes: Partial<PageContext> = {}): PageContext => ({
  kind: "subpage",
  language: "de",
  images: IMAGES,
  siteUrl: SITE,
  properties: DEFINITIONS,
  listSettings: { cardProperties: ["role", "gone", "link", "status"], cardImage: "logo" },
  ...changes,
});

test("a page's uploads are those of its meta, blocks and properties, each once", () => {
  const blocks: StoredPage["blocks"] = [
    { id: "i", type: "image", image: GONE, alt: empty, caption: empty, width: "text" },
    { id: "j", type: "image", image: LAKE, alt: empty, caption: empty, width: "text" },
  ];
  assert.deepEqual(pageUploads(subpage({ blocks }), DEFINITIONS), [LAKE, GONE, LOGO]);
});

test("a subpage resolves to its head, blocks and SEO in one language", () => {
  assert.deepEqual(resolvePageContent(subpage(), context()), {
    title: "Über",
    teaser: "Ein See.",
    cover: IMAGES[LAKE],
    logo: IMAGES[LOGO],
    properties: [
      { id: "role", name: "Rolle", display: { kind: "text", text: "Entwicklung" } },
      { id: "status", name: "Status", display: { kind: "status", label: "live", color: "red" } },
    ],
    blocks: [
      {
        id: "p",
        type: "property",
        name: "Status",
        display: { kind: "status", label: "live", color: "red" },
      },
    ],
    seo: { title: "Über", description: "Ein See.", image: IMAGES[LAKE] },
  });
});

test("SEO fields win over title, teaser and cover; what is missing is null", () => {
  const meta: SubpageMeta = {
    ...subpageMeta,
    seoTitle: t("SEO"),
    seoDescription: t("Beschreibung", "Description"),
    ogImage: LOGO,
  };
  const page = resolvePageContent(subpage({ meta }), context({ language: "en" }));
  assert.deepEqual(page.seo, { title: "SEO", description: "Description", image: IMAGES[LOGO] });

  const bare = resolvePageContent(
    subpage({ meta: { ...subpageMeta, teaser: empty, cover: GONE }, properties: {} }),
    context({ listSettings: { cardProperties: ["role"], cardImage: null } }),
  );
  assert.deepEqual(
    [bare.teaser, bare.cover, bare.logo, bare.properties, bare.blocks, bare.seo.image],
    [null, null, null, [], [], null],
  );
  const unset = context({ listSettings: { cardProperties: [], cardImage: null } });
  assert.deepEqual(resolvePageContent(subpage(), unset).logo, IMAGES[LOGO], "the first image");
});

test("the collection's first URL comes with a status in the head, unless one is chosen", () => {
  const ids = (cardProperties: string[], values: Record<string, unknown>) =>
    resolvePageContent(
      subpage({ properties: { ...VALUES, link: "https://example.com", ...values } }),
      context({
        properties: [...DEFINITIONS, { id: "code", name: t("Code"), type: "url" }],
        listSettings: { cardProperties, cardImage: null },
      }),
    ).properties.map(({ id }) => id);
  assert.deepEqual(ids(["status"], { code: "https://example.org" }), ["status", "link"]);
  assert.deepEqual(ids(["status"], { link: undefined }), ["status"]);
  assert.deepEqual(ids(["status", "code"], {}), ["status"], "the chosen one is empty");
  assert.deepEqual(ids(["status"], { status: undefined }), [], "no status to link");
  assert.deepEqual(ids(["role"], {}), ["role"]);
});

test("a singleton has a title and blocks, and no properties to show", () => {
  const page = resolvePageContent(
    subpage({ meta: singletonMeta, properties: {} }),
    context({ kind: "singleton", properties: [], listSettings: null }),
  );
  assert.deepEqual(page, {
    title: "Über",
    teaser: null,
    cover: null,
    logo: null,
    properties: [],
    blocks: [],
    seo: { title: "Über", description: null, image: null },
  });
  // A subpage whose collection has no list settings shows none either.
  const { logo, properties } = resolvePageContent(subpage(), context({ listSettings: null }));
  assert.deepEqual([logo, properties], [null, []]);
});

const status = shownProperties(["status"], DEFINITIONS, VALUES, "de")[0]!;
const role = shownProperties(["role"], DEFINITIONS, VALUES, "de")[0]!;
const link: ShownProperty = {
  id: "link",
  name: "Zur Seite",
  display: { kind: "link", url: "https://example.com" },
};
const html = (
  page: Partial<ShownPage>,
  props: Partial<Parameters<typeof PageView>[0]> = {},
): string =>
  renderToStaticMarkup(
    <PageView
      kind="subpage"
      language="de"
      siteUrl={SITE}
      page={{
        title: "See",
        cover: null,
        logo: null,
        date: null,
        properties: [],
        blocks: [],
        ...page,
      }}
      {...props}
    />,
  );
const image: ResolvedBlock = {
  id: "i",
  type: "image",
  image: IMAGES[LAKE]!,
  alt: "See",
  caption: null,
  width: "text",
};

test("a subpage without anything but a title is a head and an empty column", () => {
  const out = html({});
  assert.match(out, /<header class="grid w-full items-center gap-4 grid-cols-1"><h1/);
  assert.doesNotMatch(out, /<img|<p /);
});

test("cover, logo and date stand in the head; the cover is the image that loads at once", () => {
  const page = { cover: IMAGES[LAKE]!, logo: IMAGES[LAKE]!, date: "2026-12-19", blocks: [image] };
  const [cover, logo, block] = html(page).match(/<img [^>]*>/g)!;
  assert.match(cover!, /loading="eager"[^>]*aspect-video/);
  assert.match(logo!, /sizes="5rem"[^>]*loading="lazy"/);
  assert.doesNotMatch(logo!, /style=/, "no color behind a logo");
  assert.match(block!, /loading="lazy"/);
  assert.match(html(page), /grid-cols-\[5rem_minmax\(0,1fr\)\]/);
  assert.match(html(page), /<p class="text-xs">19.12.2026<\/p>/);
  assert.match(html(page, { language: "en" }), /<p class="text-xs">Dec 19, 2026<\/p>/);
  assert.match(html({ blocks: [image] }), /loading="eager"/, "without a cover, the first image");
});

test("a URL links the first status in the head, else it stays a link", () => {
  const linked = html({ properties: [role, link, status] });
  assert.match(
    linked,
    /Rolle[^]*<a href="https:\/\/example.com" target="_blank" rel="noopener noreferrer" class="hover:text-accent-ink"><span[^]*>live</,
  );
  assert.doesNotMatch(linked, /Zur Seite/);
  assert.match(html({ properties: [role, link] }), /<a href="https:\/\/example.com"[^]*Zur Seite/);
  assert.doesNotMatch(html({ properties: [status] }), /<a /);
});

test("a singleton shows its title larger, and no head", () => {
  const out = html({ blocks: [image] }, { kind: "singleton" });
  assert.match(
    out,
    /<div class="w-full max-w-\[80ch\]"><h1 class="text-3xl normal-case">See<\/h1><\/div>/,
  );
  assert.doesNotMatch(out, /<header/);
  assert.match(out, /loading="eager"/);
});

test("blocks carry their id only when asked, also in columns", () => {
  const divider: ResolvedBlock = { id: "d", type: "divider", kind: "line", size: "m" };
  const blocks: ResolvedBlock[] = [image, { id: "c", type: "columns", columns: [[divider], []] }];
  assert.doesNotMatch(html({ blocks }), /data-block/);
  const marked = html({ blocks }, { blockIds: true });
  assert.deepEqual(marked.match(/data-block="[^"]*" class="contents"/g), [
    'data-block="i" class="contents"',
    'data-block="c" class="contents"',
    'data-block="d" class="contents"',
  ]);
  // Apart from the marks, the preview's HTML is the website's.
  assert.equal(
    marked.replace(/<div data-block="[^"]*" class="contents">/g, "").replaceAll("</div>", ""),
    html({ blocks }).replaceAll("</div>", ""),
  );
});

test("a subpage carries its own day, else the first publishing's, else today", () => {
  const first = new Date("2026-12-24T23:30:00Z");
  assert.equal(subpageDay({ publishedAt: "2026-01-02" }, first), "2026-01-02");
  assert.equal(subpageDay({ publishedAt: null }, first), "2026-12-25");
  assert.equal(subpageDay({ publishedAt: null }, null), dayOf(new Date()));
});

test("a draft that is not valid yet still shows", () => {
  const meta = { ...subpageMeta, publishedAt: "20266-12-19" };
  const blocks: StoredPage["blocks"] = [
    { id: "b", type: "link-button", label: t("Los", "Go"), url: "https://janne", style: "plain" },
    { id: "c", type: "link-button", label: t("Halb", "Half"), url: "https://", style: "plain" },
    { id: "m", type: "markdown", source: t("[halb](https://", "[half](https://") },
  ];
  const page = resolvePageContent(subpage({ meta, blocks }), context());
  const html = renderToStaticMarkup(
    <PageView
      kind="subpage"
      page={{ ...page, date: subpageDay(meta, null) }}
      language="de"
      siteUrl={SITE}
      blockIds
    />,
  );
  assert.match(html, /20266-12-19/);
  assert.match(html, /Los[\s\S]*Halb[\s\S]*halb/);
});
