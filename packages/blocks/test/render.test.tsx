import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { Blocks, PropertyValue } from "../src/render.tsx";
import type { ResolvedBlock } from "../src/schema.ts";
import { IMAGES, LAKE, LOGO } from "./fixtures.ts";

const SITE = "https://jannegoebel.de";
const html = (blocks: ResolvedBlock[], language: "de" | "en" = "de", priority = false) =>
  renderToStaticMarkup(
    <Blocks blocks={blocks} language={language} siteUrl={SITE} priority={priority} />,
  );

const lake = IMAGES[LAKE]!;
const logo = IMAGES[LOGO]!;

test("the blocks stand in the 80ch column", () => {
  assert.equal(html([]), '<div class="flex w-full max-w-[80ch] flex-col gap-4"></div>');
});

test("markdown keeps its HTML in .jg-prose", () => {
  assert.match(
    html([{ id: "m", type: "markdown", html: "<p>Ein <strong>See</strong></p>" }]),
    /<div class="jg-prose"><p>Ein <strong>See<\/strong><\/p><\/div>/,
  );
});

test("headings carry their anchor and a link to it", () => {
  const out = html([{ id: "h", type: "heading", text: "Stack", level: 3, anchor: "stack" }], "en");
  assert.match(
    out,
    /<h3 id="stack" class="[^"]*text-lg\/7[^"]*">Stack<a href="#stack" aria-label="Link to this section"/,
  );
});

test("image blocks take their width and caption; only the first image is a priority", () => {
  const image = (id: string, width: "text" | "wide" | "full", caption: string | null) =>
    ({ id, type: "image", image: lake, alt: "Ein See", caption, width }) as const;
  const out = html([image("a", "full", "Feldberg"), image("b", "wide", null)], "de", true);
  const figures = out.match(/<figure[^]*?<\/figure>/g)!;
  assert.match(figures[0]!, /w-\[calc\(100vw-2rem\)\]/);
  assert.match(figures[0]!, /sizes="100vw"/);
  assert.match(figures[0]!, /loading="eager"/);
  assert.match(figures[0]!, /<figcaption[^>]*>Feldberg<\/figcaption>/);
  assert.match(figures[1]!, /w-\[min\(100vw-2rem,120ch\)\]/);
  assert.match(figures[1]!, /loading="lazy"/);
  assert.doesNotMatch(figures[1]!, /figcaption/);
  assert.doesNotMatch(html([image("c", "text", null)]), /eager/, "without priority, all lazy");
});

test("a gallery links each image to its largest variant for the lightbox", () => {
  const items = [
    { image: lake, alt: "See", caption: "Am See" },
    { image: logo, alt: "Logo", caption: null },
  ];
  const grid = html([{ id: "g", type: "gallery", layout: "grid", items }]);
  assert.match(
    grid,
    /<div data-gallery="g" class="grid grid-cols-\[repeat\(auto-fill,minmax\(10rem,1fr\)\)\]/,
  );
  assert.match(
    grid,
    /<a href="https:\/\/s3.example.test\/lake\/1920.webp" data-lightbox="0" data-caption="Am See" aria-label="Bild 1 vergrößern"/,
  );
  assert.match(grid, /data-lightbox="1" aria-label="Bild 2 vergrößern"/);
  assert.doesNotMatch(grid, /data-carousel/);
  const carousel = html([{ id: "c", type: "gallery", layout: "carousel", items }], "en");
  assert.match(carousel, /<div data-scroll-x="" class="[^"]*snap-x/);
  assert.match(carousel, /basis-full/, "one image at a time");
  assert.match(
    carousel,
    /data-carousel-turn="previous" aria-label="Previous image" aria-disabled="true"/,
  );
  assert.match(carousel, /data-carousel-turn="next" aria-label="Next image" aria-disabled="false"/);
  assert.match(carousel, /<span data-carousel-current="">1<\/span> \/ 2<\/p>/);
  const single = html([{ id: "s", type: "gallery", layout: "carousel", items: [items[0]!] }]);
  assert.doesNotMatch(single, /data-carousel-turn|data-carousel-current/, "nothing to turn");
});

test("tables scroll in their own box", () => {
  const out = html([
    { id: "t", type: "table", head: ["Bereich", "Seit"], rows: [["API", "2024"]] },
  ]);
  assert.match(out, /<div data-scroll-x="" class="w-full overflow-x-auto"><table/);
  assert.match(out, /<th class="[^"]*">Bereich<\/th>/);
  assert.match(out, /<td class="[^"]*">2024<\/td>/);
});

test("link buttons: plain or accent, other hosts in a new tab", () => {
  const button = (url: string, style: "plain" | "accent", external: boolean) =>
    ({ id: url, type: "link-button", label: "Los", url, style, external }) as const;
  const out = html([
    button("https://github.com/x", "accent", true),
    button("/kontakt", "plain", false),
  ]);
  const [external, own] = out.match(/<a [^]*?<\/a>/g)!;
  assert.match(external!, /target="_blank" rel="noopener noreferrer"/);
  assert.match(external!, /bg-accent/);
  assert.match(external!, /<svg[^>]*aria-hidden="true"/);
  assert.match(external!, /<span class="sr-only">\(öffnet in einem neuen Tab\)<\/span>/);
  assert.doesNotMatch(own!, /target=|<svg|bg-accent px-4/);
});

test("properties: status, pair or link", () => {
  const out = (display: Parameters<typeof PropertyValue>[0]["display"]) =>
    renderToStaticMarkup(
      <PropertyValue name="Status" display={display} language="de" siteUrl={SITE} />,
    );
  assert.match(
    out({ kind: "status", label: "live", color: "red" }),
    /bg-signal-red animate-pulse[^]*>live</,
  );
  assert.doesNotMatch(
    out({ kind: "status", label: "planning", color: "green-soft" }),
    /animate-pulse/,
  );
  assert.match(
    out({ kind: "text", text: "19.12.2026" }),
    /<span class="opacity-75">Status<\/span><span>19.12.2026<\/span>/,
  );
  assert.match(out({ kind: "link", url: "https://github.com/x" }), /target="_blank"[^]*>Status</);
  assert.doesNotMatch(out({ kind: "link", url: "https://jannegoebel.de/x" }), /target=/);
  assert.match(
    html([
      { id: "p", type: "property", name: "Rolle", display: { kind: "text", text: "Entwicklung" } },
    ]),
    /Rolle[^]*Entwicklung/,
  );
});

test("columns lay their blocks out side by side from md", () => {
  const divider = (id: string, kind: "line" | "space", size: "s" | "m" | "l") =>
    ({ id, type: "divider", kind, size }) as const;
  const out = html([
    { id: "c2", type: "columns", columns: [[divider("a", "line", "s")], []] },
    {
      id: "c3",
      type: "columns",
      columns: [[], [divider("b", "space", "s")], [divider("c", "space", "l")]],
    },
  ]);
  assert.match(
    out,
    /<div class="grid grid-cols-1 gap-4 md:grid-cols-2"><div class="flex min-w-0 flex-col gap-4"><hr/,
  );
  assert.match(
    out,
    /md:grid-cols-3[^]*<div aria-hidden="true" class="h-4"><\/div>[^]*class="h-16"/,
  );
});
