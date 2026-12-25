import assert from "node:assert/strict";
import { test } from "node:test";
import { fill } from "../src/i18n/fill.ts";
import type { PublicBlock, PublicProperty } from "../src/lib/api/public/types.gen.ts";
import {
  cardProperties,
  filterHref,
  formatDate,
  hasGallery,
  headProperties,
  pagePath,
  redirectCaching,
  resolveKey,
  responseFor,
  stripFillers,
} from "../src/lib/pages.ts";

test("a path is asked for without its trailing slash", () => {
  assert.equal(pagePath("/projekte/"), "/projekte");
  assert.equal(pagePath("/en/projects/personal-v2"), "/en/projects/personal-v2");
  assert.equal(pagePath("/"), "/");
  assert.equal(resolveKey("/projekte", null), "resolve:/projekte");
  assert.equal(resolveKey("/projekte", "live"), "resolve:/projekte?filter=live");
});

test("a filter is a link, and all is the overview without it", () => {
  assert.equal(filterHref("/projekte", "live"), "/projekte?filter=live");
  assert.equal(filterHref("/projekte", "a b"), "/projekte?filter=a%20b");
  assert.equal(filterHref("/projekte", null), "/projekte");
});

test("a day is written as its language does, whatever the server's zone", () => {
  assert.equal(formatDate("2026-12-19", "de"), "19.12.2026");
  assert.equal(formatDate("2026-12-19T00:00:00.000Z", "en"), "Dec 19, 2026");
});

test("empty strips fill the last page of five, and of ten where ten make a page", () => {
  assert.deepEqual(stripFillers(3), { always: 2, wide: 5 });
  assert.deepEqual(stripFillers(5), { always: 0, wide: 5 });
  assert.deepEqual(stripFillers(7), { always: 3, wide: 0 });
  assert.deepEqual(stripFillers(10), { always: 0, wide: 0 });
  assert.deepEqual(stripFillers(12), { always: 3, wide: 5 });
});

const status: PublicProperty = {
  id: "status",
  name: "Status",
  display: { kind: "status", label: "live", color: "red" },
};
const live: PublicProperty = {
  id: "url",
  name: "Live",
  display: { kind: "link", url: "https://example.com" },
};
const role: PublicProperty = { id: "role", name: "Rolle", display: { kind: "text", text: "Dev" } };

test("a URL links the first status in the head, else it stays a link", () => {
  assert.deepEqual(headProperties([role, live, status]), [
    { property: role, href: null },
    { property: status, href: "https://example.com" },
  ]);
  assert.deepEqual(headProperties([role, live]), [
    { property: role, href: null },
    { property: live, href: null },
  ]);
  assert.deepEqual(headProperties([status]), [{ property: status, href: null }]);
});

test("cards leave links out, which cannot sit inside their own", () => {
  assert.deepEqual(cardProperties([status, live, role]), [status, role]);
});

test("placeholders are filled, unknown ones stay", () => {
  assert.equal(fill("Seite {page} von {count}", { page: 1, count: 2 }), "Seite 1 von 2");
  assert.equal(fill("{a} {b}", { a: "x" }), "x {b}");
});

test("the lightbox comes with a gallery, also one in a column", () => {
  const divider: PublicBlock = { id: "d", type: "divider", kind: "line", size: "m" };
  const gallery: PublicBlock = { id: "g", type: "gallery", layout: "grid", items: [] };
  assert.ok(!hasGallery([divider]));
  assert.ok(hasGallery([divider, gallery]));
  assert.ok(hasGallery([{ id: "c", type: "columns", columns: [[divider], [gallery]] }]));
  assert.ok(!hasGallery([{ id: "c", type: "columns", columns: [[divider], []] }]));
});

test("nothing is a 404, an outage a 503 that says when to try again", () => {
  assert.deepEqual(responseFor("subpage"), { status: 200, headers: {} });
  assert.deepEqual(responseFor("not_found"), { status: 404, headers: {} });
  assert.deepEqual(responseFor("refused"), { status: 404, headers: {} });
  assert.deepEqual(responseFor("unavailable"), { status: 503, headers: { "Retry-After": "60" } });
});

test("a draft stays out of search engines and caches, whatever the answer", () => {
  const draft = { "X-Robots-Tag": "noindex", "Cache-Control": "private, no-store" };
  assert.deepEqual(responseFor("subpage", true), { status: 200, headers: draft });
  assert.deepEqual(responseFor("not_found", true), { status: 404, headers: draft });
  assert.deepEqual(responseFor("unavailable", true), {
    status: 503,
    headers: { ...draft, "Retry-After": "60" },
  });
});

test("a redirect is asked for again, and one of a draft is not kept", () => {
  assert.equal(redirectCaching(false), "no-cache");
  assert.equal(redirectCaching(true), "private, no-store");
});
