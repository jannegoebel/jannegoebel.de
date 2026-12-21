import assert from "node:assert/strict";
import { test } from "node:test";
import { LOCALES, otherLocale, PATHS, seoLinks, toLocale } from "../src/i18n/routes.ts";

test("German paths have no prefix, English ones live under /en, none is used twice", () => {
  const all = Object.values(PATHS).flatMap((paths) => {
    assert.doesNotMatch(paths.de, /^\/en(\/|$)/);
    assert.match(paths.en, /^\/en(\/|$)/);
    return LOCALES.map((locale) => paths[locale]);
  });
  assert.equal(new Set(all).size, all.length);
});

test("an unknown or missing locale is German", () => {
  assert.deepEqual(
    [toLocale("en"), toLocale("de"), toLocale("fr"), toLocale(undefined)],
    ["en", "de", "de", "de"],
  );
  assert.deepEqual([otherLocale("de"), otherLocale("en")], ["en", "de"]);
});

test("links a page to itself and to its translated counterpart", () => {
  const alternates = [
    { hreflang: "de", href: "https://example.org/lebenslauf" },
    { hreflang: "en", href: "https://example.org/en/resume" },
    { hreflang: "x-default", href: "https://example.org/lebenslauf" },
  ];
  assert.deepEqual(seoLinks("resume", "en", "https://example.org/"), {
    canonical: "https://example.org/en/resume",
    alternates,
  });
  assert.deepEqual(seoLinks("resume", "de", "https://example.org"), {
    canonical: "https://example.org/lebenslauf",
    alternates,
  });
});
