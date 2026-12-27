import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { createAnchors } from "../src/anchors.ts";
import { formatPath, missingFields } from "../src/completeness.ts";
import {
  hasMarkdownImages,
  localizedMarkdown,
  markdownImages,
  markdownUploads,
  type RenderOptions,
  renderMarkdown,
  type ResolvedImage,
} from "../src/markdown.ts";

const LAKE = "6762f1a2b3c4d5e6f7a8b9c0";
const LOGO = "6762f1a2b3c4d5e6f7a8b9c1";
const GONE = "aaaaaaaaaaaaaaaaaaaaaaaa";

const IMAGES: Record<string, ResolvedImage> = {
  [LAKE]: {
    url: "https://s3.example.test/lake/1920.webp",
    width: 1920,
    height: 1080,
    color: "#336699",
    variants: [
      { width: 480, url: "https://s3.example.test/lake/480.webp" },
      { width: 1920, url: "https://s3.example.test/lake/1920.webp" },
    ],
  },
  [LOGO]: {
    url: "https://s3.example.test/logo/480.webp",
    width: 480,
    height: 480,
    color: null,
    variants: [{ width: 480, url: "https://s3.example.test/logo/480.webp" }],
  },
};

const OPTIONS: RenderOptions = {
  language: "de",
  images: IMAGES,
  siteUrl: "https://jannegoebel.de",
};
const render = (source: string, options: Partial<RenderOptions> = {}) =>
  renderMarkdown(source, { ...OPTIONS, ...options });

test("raw HTML and scripts never reach the page", () => {
  const html = render(
    'Text <script>alert(1)</script> <b onclick="x">fett</b>\n\n<img src=x onerror=alert(1)>\n\n<iframe src="https://evil.example"></iframe>',
  );
  assert.doesNotMatch(html, /<script|<b|<img|<iframe|onerror|onclick/);
  assert.match(html, /fett/, "the text stays");
});

test("links keep safe targets only; other hosts open in a new tab", () => {
  const html = render(
    "[js](javascript:alert(1)) [data](data:text/html,x) [ext](https://github.com/jannegoebel) " +
      "[own](https://jannegoebel.de/projekte) [rel](/kontakt) [mail](mailto:info@jannegoebel.de) " +
      "[bad](http://[::1)",
  );
  assert.match(html, /<a>js<\/a>/);
  assert.match(html, /<a>data<\/a>/);
  assert.match(
    html,
    /<a href="https:\/\/github.com\/jannegoebel" target="_blank" rel="noopener noreferrer">ext<\/a>/,
  );
  assert.match(html, /<a href="https:\/\/jannegoebel.de\/projekte">own<\/a>/);
  assert.match(html, /<a href="\/kontakt">rel<\/a>/);
  assert.match(html, /<a href="mailto:info@jannegoebel.de">mail<\/a>/);
  assert.doesNotMatch(html, /bad<\/a>[^]*target/);
});

test("upload images become <img> with variants; others disappear", () => {
  const html = render(
    `![Ein See](upload:${LAKE})\n\n![Fremd](https://evil.example/x.png)\n\n![Weg](upload:${GONE})\n\n![Logo](upload:${LOGO})`,
  );
  const images = [...html.matchAll(/<img [^>]*>/g)].map(([tag]) => tag);
  assert.equal(images.length, 2);
  assert.equal(
    images[0],
    '<img src="https://s3.example.test/lake/1920.webp" alt="Ein See" ' +
      'srcset="https://s3.example.test/lake/480.webp 480w, https://s3.example.test/lake/1920.webp 1920w" ' +
      'sizes="(min-width: 2560px) 60rem, (min-width: 48rem) 48rem, 100vw" width="1920" height="1080" ' +
      'loading="lazy" decoding="async" style="background-color:#336699">',
  );
  assert.doesNotMatch(images[1]!, /style=/, "transparent images have no color behind them");
  assert.doesNotMatch(html, /evil|upload:/);
  assert.match(render(`![x](upload:${LAKE})`, { imageSizes: "100vw" }), /sizes="100vw"/);
});

test("headings move down a level and get unique anchors", () => {
  const html = render("# Stack\n\n## Stack\n\n###### Ganz unten\n\n## 🙂");
  assert.match(html, /<h2 id="stack">Stack<\/h2>/);
  assert.match(html, /<h3 id="stack-2">Stack<\/h3>/);
  assert.match(html, /<h6 id="ganz-unten">Ganz unten<\/h6>/);
  assert.match(html, /<h3 id="abschnitt">🙂<\/h3>/);
});

test("anchors are shared with the page's heading blocks", () => {
  const anchors = createAnchors("en");
  assert.equal(anchors("Stack"), "stack");
  assert.match(render("## Stack", { anchors, language: "en" }), /id="stack-2"/);
  assert.equal(anchors("Stack"), "stack-3");
  assert.equal(anchors(""), "section");
  assert.equal(anchors("Stack 2"), "stack-2-2", "a natural -2 does not clash either");
});

test("tables scroll in their own box", () => {
  assert.match(
    render("| a | b |\n| - | - |\n| 1 | 2 |"),
    /^<div data-scroll-x=""><table>[^]*<\/table><\/div>$/,
  );
});

test("an indent makes no code, so a pasted table stays one", () => {
  const table = "| a | b |\n| - | - |\n| 1 | 2 |";
  assert.equal(render(`    ${table}`), render(table));
  assert.equal(render("    Text"), "<p>Text</p>");
  assert.equal(render("- a\n\n      b"), render("- a\n\n  b"));
  assert.match(render("```\n    a\n```"), /^<pre><code> {4}a\n<\/code><\/pre>$/);
});

test("images and links in a table are resolved as anywhere else", () => {
  const html = render(
    `| a | b |\n| - | - |\n| ![See](upload:${LAKE}) | [x](https://example.org) |`,
  );
  assert.match(html, /<img src="https:\/\/s3\.example\.test\/lake\/1920\.webp"/);
  assert.match(html, /href="https:\/\/example\.org" target="_blank"/);
  assert.equal(html.match(/data-scroll-x/g)?.length, 1);
});

test("footnotes link within one block and carry its prefix", () => {
  const html = render("Notiz[^1]\n\n[^1]: Die Notiz.", { idPrefix: "b7-" });
  assert.match(html, /href="#b7-fn-1"/);
  assert.match(html, /id="b7-fn-1"/);
  assert.match(html, /aria-describedby="b7-footnote-label"/);
  assert.match(html, /<h2 class="sr-only" id="b7-footnote-label">Fußnoten<\/h2>/);
  assert.match(render("x[^1]\n\n[^1]: y", { language: "en" }), /Footnotes[^]*Back to content/);
});

test("images are found with their alt text, references included", () => {
  const source = `![Ein See](upload:${LAKE}) ![](upload:${LOGO}) ![x](https://elsewhere.example/a.png)\n\n![Logo][logo] ![Fehlt][missing]\n\n[logo]: upload:${LOGO}`;
  assert.deepEqual(markdownImages(source), [
    { id: LAKE, alt: "Ein See" },
    { id: LOGO, alt: "" },
    { id: LOGO, alt: "Logo" },
  ]);
  assert.deepEqual(markdownUploads(source), [LAKE, LOGO]);
});

test("publishing needs alt text for every image, per language", () => {
  const schema = z.object({ source: localizedMarkdown() });
  const value = { source: { de: `![See](upload:${LAKE})`, en: `![](upload:${LAKE})` } };
  assert.deepEqual(missingFields(schema, value), [
    { path: ["source"], language: "en", reason: "image_alt" },
  ]);
  assert.deepEqual(missingFields(schema, { source: { de: "Text", en: "" } }).map(formatPath), [
    "source.en",
  ]);
  assert.deepEqual(missingFields(schema, { source: { de: "", en: "" } }), []);
});

test("any image is found, not only uploads, and nothing that only looks like one", () => {
  for (const source of [
    `Text ![See](upload:${LAKE})`,
    "- ![x](https://example.com/x.png)",
    "![x][logo]\n\n[logo]: https://example.com/x.png",
    "a ![one](a.png) b ![two](b.png)",
  ]) {
    assert.equal(hasMarkdownImages(source), true, source);
  }
  for (const source of ["", "Hallo! [Link](/a)", "`![x](y.png)`", "![x][nowhere]"]) {
    assert.equal(hasMarkdownImages(source), false, source);
  }
});
