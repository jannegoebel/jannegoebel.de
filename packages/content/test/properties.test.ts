import assert from "node:assert/strict";
import { test } from "node:test";
import { missingFields } from "../src/completeness.ts";
import {
  type PropertyDefinition,
  PropertyDefinitionSchema,
  PropertyDefinitionsSchema,
  dayOf,
  displayProperty,
  formatDay,
  propertyUploads,
  propertyValuesSchema,
  pruneValues,
} from "../src/properties.ts";

const name = (de: string, en = de) => ({ de, en });
const UPLOAD = "6762f1a2b3c4d5e6f7a8b9c0";

const DEFINITIONS: PropertyDefinition[] = [
  {
    id: "status",
    name: name("Status"),
    type: "select",
    translatable: false,
    options: [
      { id: "live", label: name("live"), color: "red" },
      { id: "planning", label: name("planning"), color: "green-soft" },
    ],
  },
  { id: "role", name: name("Rolle", "Role"), type: "text", translatable: true },
  { id: "note", name: name("Notiz", "Note"), type: "text", translatable: false },
  { id: "since", name: name("Seit", "Since"), type: "date" },
  { id: "link", name: name("Link"), type: "url" },
  { id: "stars", name: name("Sterne", "Stars"), type: "number" },
  { id: "open", name: name("Offen", "Open"), type: "boolean" },
  { id: "logo", name: name("Logo"), type: "image" },
];

test("definitions parse with every type", () => {
  assert.deepEqual(PropertyDefinitionsSchema.parse(DEFINITIONS), DEFINITIONS);
});

test("ids of properties and of options are unique", () => {
  assert.ok(!PropertyDefinitionsSchema.safeParse([DEFINITIONS[1], DEFINITIONS[1]]).success);
  const select = DEFINITIONS[0] as Extract<PropertyDefinition, { type: "select" }>;
  const twice = { ...select, options: [select.options[0], select.options[0]] };
  assert.ok(!PropertyDefinitionSchema.safeParse(twice).success);
});

test("a definition needs its name and option labels in both languages", () => {
  const select = DEFINITIONS[0] as Extract<PropertyDefinition, { type: "select" }>;
  const draft = {
    ...select,
    name: { de: "Status", en: "" },
    options: [{ id: "live", label: { de: "", en: "" }, color: "red" }],
  };
  assert.deepEqual(
    missingFields(PropertyDefinitionSchema, draft).map((field) => field.path.join(".")),
    ["name", "options.0.label", "options.0.label"],
  );
});

test("values follow their definition", () => {
  const schema = propertyValuesSchema(DEFINITIONS);
  const values = {
    status: "live",
    role: { de: "Entwicklung", en: "Development" },
    note: "intern",
    since: "2024-03-01",
    link: "https://jannegoebel.de",
    stars: 4.5,
    open: true,
    logo: UPLOAD,
  };
  assert.deepEqual(schema.parse(values), values);
  assert.deepEqual(schema.parse({}), {}, "every value is optional");
  assert.deepEqual(schema.parse({ status: null, logo: null }), { status: null, logo: null });
});

test("values that do not fit are rejected", () => {
  const schema = propertyValuesSchema(DEFINITIONS);
  for (const values of [
    { status: "deprecated" },
    { role: "nicht lokalisiert" },
    { note: { de: "a", en: "b" } },
    { since: "01.03.2024" },
    { link: "javascript:alert(1)" },
    { link: "ftp://example.com" },
    { stars: Number.POSITIVE_INFINITY },
    { open: "ja" },
    { logo: "logo.png" },
    { unknown: 1 },
  ]) {
    assert.ok(!schema.safeParse(values).success, JSON.stringify(values));
  }
});

test("pruning drops values of deleted properties and options", () => {
  const values = { status: "live", gone: "x", logo: UPLOAD };
  const withoutLive = DEFINITIONS.map((definition) =>
    definition.type === "select"
      ? { ...definition, options: definition.options.filter((option) => option.id !== "live") }
      : definition,
  ).filter((definition) => definition.id !== "logo");
  assert.deepEqual(pruneValues(values, withoutLive), {});
  assert.deepEqual(pruneValues(values, DEFINITIONS), { status: "live", logo: UPLOAD });
});

test("pruning keeps a text when translatable is switched", () => {
  const flipped = DEFINITIONS.map((definition) =>
    definition.type === "text"
      ? { ...definition, translatable: !definition.translatable }
      : definition,
  );
  assert.deepEqual(
    pruneValues({ role: { de: "Entwicklung", en: "Development" }, note: "intern" }, flipped),
    { role: "Entwicklung", note: { de: "intern", en: "intern" } },
  );
  assert.deepEqual(pruneValues({ role: 5, note: null }, flipped), { note: null });
});

test("image properties name their uploads", () => {
  assert.deepEqual(propertyUploads({ logo: UPLOAD, note: "x" }, DEFINITIONS), [UPLOAD]);
  assert.deepEqual(propertyUploads({ logo: null }, DEFINITIONS), []);
});

test("values appear in the page's language", () => {
  const [status, role, note, since, link, stars, open, logo] = DEFINITIONS as [
    PropertyDefinition,
    PropertyDefinition,
    PropertyDefinition,
    PropertyDefinition,
    PropertyDefinition,
    PropertyDefinition,
    PropertyDefinition,
    PropertyDefinition,
  ];
  assert.deepEqual(displayProperty(status, "planning", "en"), {
    kind: "status",
    label: "planning",
    color: "green-soft",
  });
  assert.equal(displayProperty(status, "gone", "de"), null);
  assert.deepEqual(displayProperty(role, { de: "Entwicklung", en: "Development" }, "en"), {
    kind: "text",
    text: "Development",
  });
  assert.equal(displayProperty(role, { de: "Entwicklung", en: " " }, "en"), null);
  assert.deepEqual(displayProperty(note, "intern", "en"), { kind: "text", text: "intern" });
  assert.deepEqual(displayProperty(since, "2026-12-19", "de"), {
    kind: "text",
    text: "19.12.2026",
  });
  assert.deepEqual(displayProperty(since, "2026-12-19", "en"), {
    kind: "text",
    text: "12/19/2026",
  });
  assert.deepEqual(displayProperty(stars, 1234.5, "de"), { kind: "text", text: "1.234,5" });
  assert.deepEqual(displayProperty(open, true, "de"), { kind: "text", text: "ja" });
  assert.deepEqual(displayProperty(open, false, "en"), { kind: "text", text: "no" });
  assert.deepEqual(displayProperty(link, "https://jannegoebel.de", "de"), {
    kind: "link",
    url: "https://jannegoebel.de",
  });
  assert.equal(displayProperty(logo, UPLOAD, "de"), null);
  assert.equal(displayProperty(note, null, "de"), null);
  assert.equal(displayProperty(note, undefined, "de"), null);
});

test("a day is the German one, and a year still being typed stays as it is", () => {
  assert.equal(dayOf(new Date("2026-12-24T23:16:00Z")), "2026-12-25", "00:16 in winter");
  assert.equal(dayOf(new Date("2026-12-24T22:59:00Z")), "2026-12-24", "23:59 in winter");
  assert.equal(dayOf(new Date("2026-07-01T22:30:00Z")), "2026-07-02", "00:30 in summer");
  assert.equal(formatDay("2026-12-25", "de"), "25.12.2026");
  assert.equal(formatDay("20266-12-25", "de"), "20266-12-25");
});
