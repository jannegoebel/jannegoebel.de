import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DraftSlugSchema,
  SLUG_MAX_LENGTH,
  SlugSchema,
  slugConflict,
  slugify,
} from "../src/slug.ts";

test("slugify turns a title into a slug", () => {
  assert.equal(slugify("Über mich"), "ueber-mich");
  assert.equal(slugify("Größe & Maß"), "groesse-mass");
  assert.equal(slugify("Café Crème, déjà vu!"), "cafe-creme-deja-vu");
  assert.equal(slugify("  --Personal v2--  "), "personal-v2");
  assert.equal(slugify("ÄÖÜ"), "aeoeue");
  assert.equal(slugify("🙂 ❤️"), "");
  assert.equal(slugify(`${"-".repeat(50_000)}a${"- ".repeat(50_000)}`), "a");
});

test("a long slug is cut at a hyphen, or hard without one", () => {
  const words = slugify(Array.from({ length: 30 }, (_, index) => `wort${index}`).join(" "));
  assert.ok(words.length <= SLUG_MAX_LENGTH);
  assert.match(words, /^wort0-wort1-.*-wort\d+$/);
  assert.equal(slugify("a".repeat(100)), "a".repeat(SLUG_MAX_LENGTH));
  assert.equal(slugify(`${"a".repeat(SLUG_MAX_LENGTH)}-b`), "a".repeat(SLUG_MAX_LENGTH));
});

test("every suggestion is a valid slug", () => {
  for (const title of ["Über mich", "Black Eagles v2", "x".repeat(200), "a b ".repeat(40)]) {
    assert.ok(SlugSchema.safeParse(slugify(title)).success, title);
  }
});

test("slugs allow lowercase letters, digits and single hyphens", () => {
  for (const slug of ["projekte", "personal-v2", "2026"])
    assert.ok(SlugSchema.safeParse(slug).success);
  for (const slug of ["", "Projekte", "a--b", "-a", "a-", "ä", "a_b", "a".repeat(81)]) {
    assert.ok(!SlugSchema.safeParse(slug).success, slug);
  }
  assert.ok(DraftSlugSchema.safeParse("").success, "a draft may leave it empty");
});

test("module slugs and reserved paths conflict, per language", () => {
  assert.deepEqual(slugConflict("lebenslauf", "de"), { kind: "module", module: "resume" });
  assert.equal(slugConflict("lebenslauf", "en"), null);
  assert.deepEqual(slugConflict("resume", "en"), { kind: "module", module: "resume" });
  assert.deepEqual(slugConflict("impressum", "de"), { kind: "module", module: "imprint" });
  assert.deepEqual(slugConflict("cause-nobody-asked", "en"), { kind: "module", module: "quiz" });
  for (const slug of ["en", "dev", "health", "preview", "purge", "api", "quiz"]) {
    assert.deepEqual(slugConflict(slug, "de"), { kind: "reserved" }, slug);
  }
  assert.equal(slugConflict("projekte", "de"), null);
});
