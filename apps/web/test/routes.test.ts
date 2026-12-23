import assert from "node:assert/strict";
import { test } from "node:test";
import {
  isCurrent,
  moduleAlternates,
  otherLocale,
  seoLinks,
  toLocale,
} from "../src/i18n/routes.ts";

test("an unknown or missing locale is German", () => {
  assert.deepEqual(
    [toLocale("en"), toLocale("de"), toLocale("fr"), toLocale(undefined)],
    ["en", "de", "de", "de"],
  );
  assert.deepEqual([otherLocale("de"), otherLocale("en")], ["en", "de"]);
});

test("module tabs have their paths in both languages", () => {
  assert.deepEqual(moduleAlternates("resume"), { de: "/lebenslauf", en: "/en/resume" });
  assert.deepEqual(moduleAlternates("home"), { de: "/", en: "/en" });
});

test("an entry is current on its page and on the pages below it", () => {
  assert.ok(isCurrent("/projekte", "/projekte"));
  assert.ok(isCurrent("/projekte", "/projekte/"));
  assert.ok(isCurrent("/projekte", "/projekte/personal-v2"));
  assert.ok(!isCurrent("/projekte", "/projekte-alt"));
  assert.ok(!isCurrent("/en/projects", "/projekte"));
  assert.ok(!isCurrent("/projekte", "/"), "the root is no entry's");
});

test("links a page to itself and to its translated counterpart", () => {
  const alternates = [
    { hreflang: "de", href: "https://example.org/lebenslauf" },
    { hreflang: "en", href: "https://example.org/en/resume" },
    { hreflang: "x-default", href: "https://example.org/lebenslauf" },
  ];
  assert.deepEqual(seoLinks(moduleAlternates("resume"), "en", "https://example.org/"), {
    canonical: "https://example.org/en/resume",
    alternates,
  });
  assert.deepEqual(seoLinks(moduleAlternates("resume"), "de", "https://example.org"), {
    canonical: "https://example.org/lebenslauf",
    alternates,
  });
});
