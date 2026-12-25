import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { formatPath, missingFields } from "../src/completeness.ts";
import { localizedText, required } from "../src/localized.ts";

/** A page-like schema with nested blocks, as packages/blocks will build them. */
const Image = z.object({ type: z.literal("image"), alt: localizedText(200, { required: true }) });
const Markdown = z.object({ type: z.literal("markdown"), source: localizedText(10_000) });
const Button = z.object({
  type: z.literal("button"),
  label: localizedText(60, { required: true }),
  url: required(z.string()),
  image: required(z.string().nullable()).optional(),
});
const Columns = z.object({
  type: z.literal("columns"),
  columns: z.array(z.array(z.discriminatedUnion("type", [Image, Markdown]))),
});
const Page = z.object({
  title: localizedText(120, { required: true }),
  teaser: localizedText(300).optional(),
  subtitle: localizedText(100, { required: true }).optional(),
  caption: localizedText(100).nullable(),
  tags: z.record(z.string(), localizedText(40)),
  blocks: z.array(z.union([Image, Markdown, Button, Columns])),
  extra: z.lazy(() => z.object({ note: localizedText(50) })).default({ note: { de: "", en: "" } }),
  piped: z.object({ hint: localizedText(50) }).pipe(z.object({ hint: z.any() })),
});

const complete = {
  title: { de: "Personal v2", en: "Personal v2" },
  subtitle: { de: "Website", en: "Website" },
  teaser: { de: "", en: "" },
  caption: null,
  tags: {},
  blocks: [],
  extra: { note: { de: "", en: "" } },
  piped: { hint: { de: "", en: "" } },
};

const paths = (value: unknown) => missingFields(Page, value).map(formatPath);

test("a complete page has nothing missing", () => {
  assert.deepEqual(missingFields(Page, complete), []);
});

test("an optional field needs both languages or neither", () => {
  assert.deepEqual(missingFields(Page, { ...complete, teaser: { de: "Kurz", en: "  " } }), [
    { path: ["teaser"], language: "en", reason: "translation" },
  ]);
  assert.deepEqual(paths({ ...complete, teaser: undefined, caption: { de: "", en: "Lake" } }), [
    "caption.de",
  ]);
});

test("a required field needs both languages, even when both are empty", () => {
  assert.deepEqual(missingFields(Page, { ...complete, title: { de: "", en: "" } }), [
    { path: ["title"], language: "de", reason: "required" },
    { path: ["title"], language: "en", reason: "required" },
  ]);
  assert.deepEqual(missingFields(Page, { ...complete, title: { de: "Titel", en: "" } }), [
    { path: ["title"], language: "en", reason: "translation" },
  ]);
});

test("a required field that is missing altogether counts in both languages", () => {
  assert.deepEqual(paths({ ...complete, title: undefined }), ["title.de", "title.en"]);
  assert.deepEqual(paths({ ...complete, subtitle: undefined }), ["subtitle.de", "subtitle.en"]);
});

test("blocks report their index and the field of their type", () => {
  const blocks = [
    { type: "markdown", source: { de: "Text", en: "" } },
    { type: "image", alt: { de: "", en: "" } },
    { type: "button", label: { de: "Los", en: "Go" }, url: " ", image: "logo" },
    {
      type: "button",
      label: { de: "Los", en: "Go" },
      url: "https://jannegoebel.de",
      image: "logo",
    },
    { type: "button", label: { de: "Los", en: "Go" }, url: "/kontakt", image: null },
  ];
  assert.deepEqual(paths({ ...complete, blocks }), [
    "blocks.0.source.en",
    "blocks.1.alt.de",
    "blocks.1.alt.en",
    "blocks.2.url",
    "blocks.4.image",
  ]);
});

test("nested arrays, records, lazy, default and pipe are walked", () => {
  const value = {
    ...complete,
    tags: { status: { de: "", en: "live" } },
    blocks: [{ type: "columns", columns: [[{ type: "image", alt: { de: "Ein See", en: "" } }]] }],
    extra: { note: { de: "Notiz", en: "" } },
    piped: { hint: { de: "", en: "Hint" } },
  };
  assert.deepEqual(paths(value), [
    "tags.status.de",
    "blocks.0.columns.0.0.alt.en",
    "extra.note.en",
    "piped.hint.de",
  ]);
});

test("values that do not fit the schema are skipped, not reported", () => {
  assert.deepEqual(missingFields(Page, "nonsense"), []);
  assert.deepEqual(paths({ ...complete, blocks: "none", tags: [] }), []);
  assert.deepEqual(paths({ ...complete, blocks: [{ type: "video" }] }), []);
});
