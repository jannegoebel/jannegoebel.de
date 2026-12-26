import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { LegalView } from "../src/render.tsx";

const html = "<h2>1. Teil</h2><p>Text</p>";

test("a legal text shows its title, its day and its HTML", () => {
  const out = renderToStaticMarkup(
    <LegalView page="privacy" effectiveDate="2026-12-20" html={html} language="de" />,
  );
  assert.match(out, /<h1[^>]*>Datenschutz<\/h1>/);
  assert.match(out, /Stand: <time dateTime="2026-12-20">20\.12\.2026<\/time>/i);
  assert.match(out, /<div class="jg-prose"><h2>1\. Teil<\/h2><p>Text<\/p><\/div>/);
  assert.match(
    renderToStaticMarkup(
      <LegalView page="imprint" effectiveDate="2026-12-20" html={html} language="en" />,
    ),
    /<h1[^>]*>Imprint<\/h1><p[^>]*>As of: <time[^>]*>Dec 20, 2026<\/time>/,
  );
});

test("a draft has no day yet", () => {
  const out = renderToStaticMarkup(
    <LegalView page="privacy" effectiveDate={null} html={html} language="de" />,
  );
  assert.match(out, /Stand: beim Veröffentlichen/);
  assert.doesNotMatch(out, /<time/);
});
