import { formatPath, missingFields, type PropertyDefinition } from "@jg/content";
import assert from "node:assert/strict";
import { test } from "node:test";
import { BLOCK_TYPE_ORDER, BLOCK_TYPES, emptyBlock } from "../src/registry.ts";
import {
  type Block,
  BlockSchema,
  BlocksSchema,
  blocksProperties,
  blocksUploads,
  duplicateBlockIds,
  isExternal,
  pageContentSchema,
  ResolvedBlockSchema,
  resolveBlocks,
} from "../src/schema.ts";
import { context, DEFINITIONS, empty, GONE, LAKE, LOGO, t } from "./fixtures.ts";

const PAGE: Block[] = [
  { id: "md", type: "markdown", source: t(`Ein **See**\n\n![See](upload:${LAKE})`, "A lake") },
  { id: "h", type: "heading", text: t("Stack"), level: 2 },
  {
    id: "img",
    type: "image",
    image: LAKE,
    alt: t("Ein See", "A lake"),
    caption: t("Feldberg"),
    width: "wide",
  },
  {
    id: "gal",
    type: "gallery",
    layout: "grid",
    items: [
      { image: LAKE, alt: t("See", "Lake"), caption: empty },
      { image: GONE, alt: t("Weg", "Gone"), caption: empty },
      { image: LOGO, alt: t("Logo"), caption: t("Das Logo", "The logo") },
    ],
  },
  {
    id: "tab",
    type: "table",
    rows: [
      [t("Bereich", "Area"), t("Technik", "Tech"), empty],
      [empty, empty, empty],
      [t("API"), t("Fastify"), empty],
    ],
  },
  {
    id: "btn",
    type: "link-button",
    label: t("Zur Live-Version", "Live version"),
    url: "https://github.com/x",
    style: "accent",
  },
  { id: "prop", type: "property", property: "status" },
  {
    id: "col",
    type: "columns",
    columns: [
      [{ id: "c1", type: "heading", text: t("Stack"), level: 3 }],
      [{ id: "c2", type: "image", image: LOGO, alt: t("Logo"), caption: empty, width: "text" }],
    ],
  },
  { id: "div", type: "divider", kind: "space", size: "l" },
];

test("a page with every block parses, and so does its resolved form", () => {
  assert.deepEqual(BlocksSchema.parse(PAGE), PAGE);
  const resolved = resolveBlocks(PAGE, context());
  assert.equal(resolved.length, PAGE.length);
  for (const block of resolved) assert.ok(ResolvedBlockSchema.safeParse(block).success, block.type);
});

test("resolving picks the language, looks up images and shares the anchors", () => {
  const [md, heading, image, gallery, table, button, property, columns] = resolveBlocks(
    PAGE,
    context({ language: "en" }),
  );
  assert.deepEqual(md, { id: "md", type: "markdown", html: "<p>A lake</p>" });
  assert.deepEqual(heading, { id: "h", type: "heading", text: "Stack", level: 2, anchor: "stack" });
  assert.deepEqual(image, {
    id: "img",
    type: "image",
    image: context().images[LAKE],
    alt: "A lake",
    caption: "Feldberg",
    width: "wide",
  });
  assert.equal(
    gallery?.type === "gallery" && gallery.items.length,
    2,
    "the missing upload is left out",
  );
  assert.deepEqual(gallery?.type === "gallery" && gallery.items[1]?.caption, "The logo");
  assert.deepEqual(table, {
    id: "tab",
    type: "table",
    head: ["Area", "Tech"],
    rows: [["API", "Fastify"]],
  });
  assert.deepEqual(button, {
    id: "btn",
    type: "link-button",
    label: "Live version",
    url: "https://github.com/x",
    style: "accent",
    external: true,
  });
  assert.deepEqual(property, {
    id: "prop",
    type: "property",
    name: "Status",
    display: { kind: "status", label: "live", color: "red" },
  });
  assert.equal(
    columns?.type === "columns" &&
      columns.columns[0]?.[0]?.type === "heading" &&
      columns.columns[0][0].anchor,
    "stack-2",
  );
});

test("markdown images resolve and footnotes carry the block's id", () => {
  const [md] = resolveBlocks(
    [{ id: "b1", type: "markdown", source: t(`x[^1]\n\n[^1]: y`) }],
    context(),
  );
  assert.match(md?.type === "markdown" ? md.html : "", /id="b1-fn-1"/);
  const [lake] = resolveBlocks(PAGE.slice(0, 1), context());
  assert.match(
    lake?.type === "markdown" ? lake.html : "",
    /srcset="https:\/\/s3.example.test\/lake\/480.webp 480w/,
  );
});

test("blocks with nothing to show are left out", () => {
  const blocks: Block[] = [
    { id: "a", type: "markdown", source: t("  ", "") },
    { id: "b", type: "heading", text: t("", "Only English"), level: 2 },
    { id: "c", type: "image", image: null, alt: empty, caption: empty, width: "text" },
    { id: "d", type: "image", image: GONE, alt: t("x"), caption: empty, width: "text" },
    {
      id: "e",
      type: "gallery",
      layout: "carousel",
      items: [{ image: GONE, alt: t("x"), caption: empty }],
    },
    { id: "f", type: "table", rows: [[empty, empty]] },
    { id: "g", type: "table", rows: [] },
    { id: "h", type: "link-button", label: t("Los"), url: "", style: "plain" },
    { id: "i", type: "link-button", label: empty, url: "/kontakt", style: "plain" },
    { id: "j", type: "property", property: "gone" },
    { id: "k", type: "property", property: "logo" },
    { id: "l", type: "columns", columns: [[{ id: "l1", type: "markdown", source: empty }], []] },
  ];
  assert.deepEqual(resolveBlocks(blocks, context()), []);
  assert.deepEqual(
    resolveBlocks(
      [{ id: "m", type: "property", property: "status" }],
      context({ properties: undefined }),
    ),
    [],
  );
});

test("in a template, property blocks show the property's name", () => {
  const blocks: Block[] = [
    { id: "a", type: "property", property: "role" },
    { id: "b", type: "property", property: "gone" },
    { id: "c", type: "property", property: "logo" },
  ];
  assert.deepEqual(
    resolveBlocks(blocks, context({ properties: { definitions: DEFINITIONS, values: null } })),
    [{ id: "a", type: "property", name: "Rolle", display: { kind: "text", text: "" } }],
  );
});

test("an empty column keeps its place", () => {
  const [columns] = resolveBlocks(
    [
      {
        id: "c",
        type: "columns",
        columns: [[], [{ id: "x", type: "divider", kind: "line", size: "s" }]],
      },
    ],
    context(),
  );
  assert.deepEqual(columns, {
    id: "c",
    type: "columns",
    columns: [[], [{ id: "x", type: "divider", kind: "line", size: "s" }]],
  });
});

test("columns hold no columns, two or three of them", () => {
  const inner = { id: "i", type: "columns", columns: [[], []] };
  assert.ok(!BlockSchema.safeParse({ id: "c", type: "columns", columns: [[inner], []] }).success);
  assert.ok(!BlockSchema.safeParse({ id: "c", type: "columns", columns: [[]] }).success);
  assert.ok(
    !BlockSchema.safeParse({ id: "c", type: "columns", columns: [[], [], [], []] }).success,
  );
  assert.ok(BlockSchema.safeParse({ id: "c", type: "columns", columns: [[], [], []] }).success);
});

test("tables keep their rows rectangular", () => {
  const ragged = { id: "t", type: "table", rows: [[empty, empty], [empty]] };
  assert.ok(!BlockSchema.safeParse(ragged).success);
});

test("link buttons point to the web, mail or a path of the website", () => {
  const button = (url: string) => ({
    id: "b",
    type: "link-button",
    label: t("x"),
    url,
    style: "plain",
  });
  for (const url of [
    "",
    "https://jannegoebel.de",
    "mailto:info@jannegoebel.de",
    "/kontakt",
    "/en/contact#mail",
  ]) {
    assert.ok(BlockSchema.safeParse(button(url)).success, url);
  }
  for (const url of [
    "javascript:alert(1)",
    "//evil.example",
    "ftp://x.de",
    "kontakt",
    "mailto:x",
  ]) {
    assert.ok(!BlockSchema.safeParse(button(url)).success, url);
  }
  assert.equal(isExternal("/kontakt", "https://jannegoebel.de"), false);
  assert.equal(isExternal("https://jannegoebel.de/x", "https://jannegoebel.de"), false);
  assert.equal(isExternal("http://[::1", "https://jannegoebel.de"), false);
});

test("publishing needs alt texts, heading texts, button labels and URLs, and the image", () => {
  const blocks: Block[] = [
    { id: "a", type: "image", image: null, alt: empty, caption: t("Bild", ""), width: "text" },
    { id: "b", type: "heading", text: t("Titel", ""), level: 2 },
    { id: "c", type: "link-button", label: empty, url: "", style: "plain" },
    {
      id: "d",
      type: "gallery",
      layout: "grid",
      items: [{ image: LAKE, alt: t("See", ""), caption: empty }],
    },
    { id: "e", type: "markdown", source: t(`![](upload:${LAKE})`, `![Lake](upload:${LAKE})`) },
    {
      id: "f",
      type: "columns",
      columns: [[{ id: "f1", type: "heading", text: empty, level: 3 }], []],
    },
  ];
  const missing = missingFields(BlocksSchema, blocks).map(
    (field) => `${formatPath(field)} ${field.reason}`,
  );
  assert.deepEqual(missing, [
    "0.image required",
    "0.alt.de required",
    "0.alt.en required",
    "0.caption.en translation",
    "1.text.en translation",
    "2.label.de required",
    "2.label.en required",
    "2.url required",
    "3.items.0.alt.en translation",
    "4.source.de image_alt",
    "5.columns.0.0.text.de required",
    "5.columns.0.0.text.en required",
  ]);
});

test("uploads, properties and ids of the blocks", () => {
  assert.deepEqual(blocksUploads(PAGE), [LAKE, GONE, LOGO]);
  assert.deepEqual(blocksUploads([]), []);
  assert.deepEqual(
    blocksUploads([
      { id: "i", type: "image", image: null, alt: empty, caption: empty, width: "text" },
    ]),
    [],
  );
  const withProperties: Block[] = [
    { id: "p", type: "property", property: "status" },
    {
      id: "c",
      type: "columns",
      columns: [
        [{ id: "q", type: "property", property: "role" }],
        [{ id: "r", type: "property", property: "status" }],
      ],
    },
  ];
  assert.deepEqual(blocksProperties(withProperties), ["status", "role"]);
  assert.deepEqual(blocksProperties(PAGE.slice(0, 3)), []);
  const twice: Block[] = [
    { id: "x", type: "divider", kind: "line", size: "s" },
    {
      id: "c",
      type: "columns",
      columns: [[{ id: "x", type: "divider", kind: "line", size: "s" }], []],
    },
  ];
  assert.deepEqual(duplicateBlockIds(twice), ["x"]);
  assert.ok(!BlocksSchema.safeParse(twice).success);
});

test("every type has its entry, and a new block of it is a valid draft", () => {
  assert.deepEqual(BLOCK_TYPE_ORDER, [
    "markdown",
    "heading",
    "image",
    "gallery",
    "table",
    "link-button",
    "property",
    "columns",
    "divider",
  ]);
  for (const type of BLOCK_TYPE_ORDER) {
    const block = emptyBlock(type, `new-${type}`, "status");
    assert.equal(block.type, type);
    assert.ok(BlockSchema.safeParse(block).success, type);
    assert.equal(BLOCK_TYPES[type].inColumns, type !== "columns");
  }
  assert.equal(BLOCK_TYPES.property.multitonOnly, true);
});

test("a page's content follows its kind and its collection's properties", () => {
  const meta = {
    title: t("Projekt", "Project"),
    seoTitle: empty,
    seoDescription: empty,
    ogImage: null,
  };
  const subpageMeta = {
    ...meta,
    slug: t("projekt", "project"),
    teaser: { de: "Kurz", en: "" },
    cover: null,
    publishedAt: null,
  };
  const status: PropertyDefinition = {
    id: "status",
    type: "select",
    name: t("Status"),
    translatable: false,
    options: [{ id: "live", label: t("live"), color: "green" }],
  };
  const singleton = pageContentSchema("singleton", []);
  assert.ok(singleton.safeParse({ meta, blocks: [], properties: {} }).success);
  assert.ok(!singleton.safeParse({ meta, blocks: [], properties: { status: "live" } }).success);
  const subpage = pageContentSchema("subpage", [status]);
  const content = { meta: subpageMeta, blocks: PAGE, properties: { status: "live" } };
  assert.ok(subpage.safeParse(content).success);
  assert.ok(!subpage.safeParse({ ...content, properties: { status: "gone" } }).success);
  assert.deepEqual(missingFields(subpage, content).map(formatPath).slice(0, 1), ["meta.teaser.en"]);
});
