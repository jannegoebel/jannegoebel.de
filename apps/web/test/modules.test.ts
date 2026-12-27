import assert from "node:assert/strict";
import { test } from "node:test";
import type { PublicNavigation, PublicResolved } from "../src/lib/api/public/types.gen.ts";
import { footerModules, moduleSitemap, quizPath, withViews } from "../src/lib/modules.ts";

const entry = (kind: "module" | "collection", key: string) => ({
  kind,
  key,
  label: { de: key, en: key },
  path: { de: `/${key}`, en: `/en/${key}` },
});
const navigation: PublicNavigation = {
  entries: [entry("module", "resume"), entry("collection", "jannegram")],
  legalPages: ["privacy"],
};
const resume: PublicResolved = {
  kind: "module",
  module: "resume",
  language: "de",
  alternates: { de: "/lebenslauf", en: "/en/resume" },
  navigation,
  preview: null,
};

test("a module without a view is nothing, with the navigation still there", () => {
  assert.deepEqual(withViews(resume, ["home"]), {
    kind: "not_found",
    language: "de",
    navigation,
    preview: null,
  });
  assert.equal(withViews(resume, ["home", "resume"]), resume);
  const nothing: PublicResolved = { kind: "not_found", language: "en", navigation, preview: null };
  assert.equal(withViews(nothing), nothing, "whatever is no module stays");
});

test("the sitemap has home and the visible modules with a view", () => {
  const paths = (entries: ReturnType<typeof moduleSitemap>) =>
    entries.map(({ alternates }) => alternates.en);
  assert.deepEqual(paths(moduleSitemap(navigation)), [
    "/en",
    "/en/resume",
    "/en/contact",
    "/en/privacy",
  ]);
  assert.deepEqual(
    paths(moduleSitemap(navigation, ["home", "jannegram", "resume", "contact", "quiz"])),
    ["/en", "/en/resume", "/en/contact"],
    "contact always, but no hidden tab and no quiz",
  );
  assert.deepEqual(paths(moduleSitemap({ entries: [], legalPages: [] }, ["home", "resume"])), [
    "/en",
  ]);
});

test("Home leads to the quiz only once it has a view", () => {
  assert.equal(quizPath("de"), null);
  assert.equal(quizPath("de", ["home", "quiz"]), "/wer-hat-gefragt");
  assert.equal(quizPath("en", ["home", "quiz"]), "/en/cause-nobody-asked");
});

test("the footer has contact, and a legal text once it is published", () => {
  assert.deepEqual(footerModules(navigation), ["privacy", "contact"]);
  assert.deepEqual(footerModules({ ...navigation, legalPages: [] }), ["contact"]);
  assert.deepEqual(footerModules(navigation, ["home"]), []);
  assert.deepEqual(
    moduleSitemap(navigation, ["home", "imprint", "privacy"]).map(
      ({ alternates }) => alternates.de,
    ),
    ["/", "/datenschutz"],
  );
});
