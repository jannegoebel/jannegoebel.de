import assert from "node:assert/strict";
import { test } from "node:test";
import { cardImageOf } from "../src/card-image.ts";
import { formatPath, missingFields } from "../src/completeness.ts";
import {
  DEFAULT_LIST_SETTINGS,
  type ListSettings,
  ListSettingsSchema,
  listSettingsProblems,
  pruneListSettings,
} from "../src/list-settings.ts";
import { metaUploads, SingletonMetaSchema, SubpageMetaSchema } from "../src/page.ts";
import type { PropertyDefinition } from "../src/properties.ts";

const empty = { de: "", en: "" };
const COVER = "6762f1a2b3c4d5e6f7a8b9c0";
const OG = "6762f1a2b3c4d5e6f7a8b9c1";

const subpage = {
  title: { de: "Personal v2", en: "Personal v2" },
  slug: { de: "personal-v2", en: "personal-v2" },
  teaser: empty,
  seoTitle: empty,
  seoDescription: empty,
  cover: COVER,
  ogImage: null,
  publishedAt: null,
};

test("a subpage needs title and slug in both languages", () => {
  const draft = SubpageMetaSchema.parse({
    ...subpage,
    title: { de: "Titel", en: "" },
    slug: empty,
  });
  assert.deepEqual(missingFields(SubpageMetaSchema, draft).map(formatPath), [
    "title.en",
    "slug.de",
    "slug.en",
  ]);
  assert.deepEqual(missingFields(SubpageMetaSchema, subpage), []);
});

test("metadata rejects invalid slugs, dates, uploads and long texts", () => {
  for (const change of [
    { slug: { de: "Personal V2", en: "" } },
    { publishedAt: "19.12.2026" },
    { cover: "cover.jpg" },
    { seoDescription: { de: "x".repeat(161), en: "" } },
  ]) {
    assert.ok(
      !SubpageMetaSchema.safeParse({ ...subpage, ...change }).success,
      JSON.stringify(change),
    );
  }
  assert.equal(
    SubpageMetaSchema.parse({ ...subpage, title: { de: " Titel ", en: "Title" } }).title.de,
    "Titel",
  );
});

test("a singleton has no slug, date, teaser or cover", () => {
  const meta = SingletonMetaSchema.parse({ ...subpage, ogImage: OG });
  assert.deepEqual(Object.keys(meta).sort(), ["ogImage", "seoDescription", "seoTitle", "title"]);
  assert.deepEqual(metaUploads(meta), [OG]);
  assert.deepEqual(metaUploads(SubpageMetaSchema.parse({ ...subpage, ogImage: OG })), [OG, COVER]);
});

const DEFINITIONS: PropertyDefinition[] = [
  {
    id: "status",
    name: { de: "Status", en: "Status" },
    type: "select",
    translatable: false,
    options: [],
  },
  { id: "since", name: { de: "Seit", en: "Since" }, type: "date" },
  { id: "logo", name: { de: "Logo", en: "Logo" }, type: "image" },
  { id: "role", name: { de: "Rolle", en: "Role" }, type: "text", translatable: true },
];

const settings: ListSettings = {
  sort: { by: "property", property: "status", direction: "asc" },
  cardProperties: ["status", "role"],
  cardImage: "logo",
  filter: "status",
};

test("list settings that fit the properties have no problems", () => {
  assert.deepEqual(ListSettingsSchema.parse(settings), settings);
  assert.deepEqual(listSettingsProblems(settings, DEFINITIONS), []);
  assert.deepEqual(listSettingsProblems(DEFAULT_LIST_SETTINGS, []), []);
  assert.ok(
    !ListSettingsSchema.safeParse({ ...settings, cardProperties: ["a", "b", "c", "d"] }).success,
  );
});

test("the card image is the chosen property, else the first image", () => {
  assert.equal(cardImageOf({ cardImage: "chosen" }, DEFINITIONS), "chosen");
  assert.equal(cardImageOf({ cardImage: null }, DEFINITIONS), "logo");
  assert.equal(cardImageOf({ cardImage: null }, []), null);
  assert.equal(cardImageOf(null, DEFINITIONS), null);
});

test("list settings name what does not fit", () => {
  const wrong: ListSettings = {
    sort: { by: "property", property: "role", direction: "desc" },
    cardProperties: ["logo", "gone", "since", "since"],
    cardImage: "status",
    filter: "since",
  };
  assert.deepEqual(listSettingsProblems(wrong, DEFINITIONS), [
    { field: "sort", property: "role", reason: "wrong_type" },
    { field: "cardProperties", property: "logo", reason: "wrong_type" },
    { field: "cardProperties", property: "gone", reason: "unknown_property" },
    { field: "cardProperties", property: "since", reason: "duplicate" },
    { field: "cardImage", property: "status", reason: "wrong_type" },
    { field: "filter", property: "since", reason: "wrong_type" },
  ]);
});

test("deleted properties leave the settings; a sort by one falls back to the date", () => {
  assert.deepEqual(pruneListSettings(settings, DEFINITIONS.slice(1)), {
    sort: DEFAULT_LIST_SETTINGS.sort,
    cardProperties: ["role"],
    cardImage: "logo",
    filter: null,
  });
  assert.deepEqual(pruneListSettings(settings, DEFINITIONS), settings);
  const byDate: ListSettings = { ...DEFAULT_LIST_SETTINGS, cardImage: "gone" };
  assert.deepEqual(pruneListSettings(byDate, DEFINITIONS), DEFAULT_LIST_SETTINGS);
});
