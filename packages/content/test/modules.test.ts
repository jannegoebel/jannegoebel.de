import assert from "node:assert/strict";
import { test } from "node:test";
import { both } from "../src/localized.ts";
import {
  FOOTER_MODULES,
  isLegalPage,
  LEGAL_PAGE_KEYS,
  moduleOf,
  MODULE_KEYS,
  MODULES,
  modulePath,
  pathOf,
  SORTABLE_MODULES,
} from "../src/modules.ts";
import { SlugSchema } from "../src/slug.ts";

test("module paths: German without prefix, English under /en", () => {
  assert.equal(modulePath("home", "de"), "/");
  assert.equal(modulePath("home", "en"), "/en");
  assert.equal(modulePath("resume", "de"), "/lebenslauf");
  assert.equal(modulePath("resume", "en"), "/en/resume");
  assert.equal(modulePath("privacy", "en"), "/en/privacy");
});

test("only tabs with their own entry can be sorted", () => {
  assert.deepEqual(SORTABLE_MODULES, ["jannegram", "resume"]);
});

test("the footer has the legal texts, then contact", () => {
  assert.deepEqual(FOOTER_MODULES, [...LEGAL_PAGE_KEYS, "contact"]);
  assert.deepEqual(MODULE_KEYS.filter(isLegalPage), LEGAL_PAGE_KEYS);
});

test("every module slug but Home's is a valid slug", () => {
  for (const [key, module] of Object.entries(MODULES)) {
    if (key === "home") continue;
    for (const slug of Object.values(module.slug))
      assert.ok(SlugSchema.safeParse(slug).success, slug);
  }
});

test("both puts one value into every language", () => {
  assert.deepEqual(both("x"), { de: "x", en: "x" });
});

test("paths of collections and subpages follow the same rule", () => {
  assert.equal(pathOf("de", "projekte", "personal-v2"), "/projekte/personal-v2");
  assert.equal(pathOf("en", "projects"), "/en/projects");
  assert.equal(pathOf("de"), "/");
});

test("every module has a name in both languages", () => {
  for (const module of Object.values(MODULES)) {
    assert.ok(module.label.de && module.label.en);
  }
});

test("a module is found by its slug in that language only", () => {
  assert.equal(moduleOf("lebenslauf", "de"), "resume");
  assert.equal(moduleOf("resume", "en"), "resume");
  assert.equal(moduleOf("resume", "de"), null);
  assert.equal(moduleOf("", "de"), null, "Home is no slug");
});
