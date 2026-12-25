import assert from "node:assert/strict";
import { test } from "node:test";
import * as content from "../src/index.ts";
import * as plain from "../src/plain.ts";

test("the entry without zod hands out the same values as the package", () => {
  const everything: Record<string, unknown> = { ...content };
  const entries = Object.entries({ ...plain });
  assert.ok(entries.some(([name]) => name === "PROPERTY_TYPES"));
  assert.ok(entries.some(([name]) => name === "slugify"));
  for (const [name, value] of entries) assert.equal(value, everything[name], name);
});
