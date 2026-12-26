import assert from "node:assert/strict";
import { test } from "node:test";
import { LEGAL_TEXT_MAX_LENGTH, LegalContentSchema, missingLegalTexts } from "../src/index.ts";

test("a legal text needs both languages and no images", () => {
  assert.deepEqual(missingLegalTexts({ de: "# Eins", en: "# One" }), []);
  assert.deepEqual(missingLegalTexts({ de: "", en: " \n" }), [
    { language: "de", reason: "required" },
    { language: "en", reason: "required" },
  ]);
  assert.deepEqual(missingLegalTexts({ de: "Text ![Bild](https://example.com/a.png)", en: "" }), [
    { language: "en", reason: "translation" },
    { language: "de", reason: "image" },
  ]);
});

test("a legal text is kept as it is typed, up to its length", () => {
  const typed = { de: "Text \n", en: "" };
  assert.deepEqual(LegalContentSchema.parse(typed), typed);
  const long = "a".repeat(LEGAL_TEXT_MAX_LENGTH);
  assert.ok(LegalContentSchema.safeParse({ de: long, en: "" }).success);
  assert.ok(!LegalContentSchema.safeParse({ de: `${long}a`, en: "" }).success);
});
