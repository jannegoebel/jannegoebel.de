import { z } from "zod";
import { contentRegistry, LANGUAGES, type Language } from "./localized.ts";
import { markdownImages } from "./markdown.ts";

/**
 * A field that keeps a page from being published.
 *
 * - `translation`: one language is filled, `language` is the empty one.
 * - `required`: a required field is empty; for a localized one there is an entry per language,
 *   for a plain one `language` is null.
 * - `image_alt`: an image in a Markdown text of that language has no alt text.
 */
export type MissingField = {
  path: (string | number)[];
  language: Language | null;
  reason: "translation" | "required" | "image_alt";
};

/** The path as the dashboard and the API's `data.missing` write it: `blocks.3.alt.en`. */
export function formatPath(field: MissingField): string {
  return [...field.path, ...(field.language ? [field.language] : [])].join(".");
}

/** Fields that need filling are strings; a missing one is empty too. */
function isEmpty(value: unknown): boolean {
  return typeof value !== "string" || value.trim() === "";
}

/**
 * Every field of `value` that is not ready to be published, in the order of the schema.
 * `value` is a draft that already passed `schema`; values that do not are skipped.
 */
export function missingFields(schema: z.ZodType, value: unknown): MissingField[] {
  const missing: MissingField[] = [];
  walk(schema, value, [], missing);
  return missing;
}

function walk(
  schema: z.ZodType,
  value: unknown,
  path: (string | number)[],
  missing: MissingField[],
): void {
  const meta = contentRegistry.get(schema);
  if (meta?.kind === "localized") {
    checkLocalized(value, meta.required, path, missing);
    if (meta.markdown && isRecord(value)) checkImageAlts(value, path, missing);
    return;
  }
  if (meta?.kind === "required") {
    if (isEmpty(value)) missing.push({ path, language: null, reason: "required" });
    return;
  }

  if (schema instanceof z.ZodOptional || schema instanceof z.ZodNullable) {
    const inner = schema.unwrap() as z.ZodType;
    // An empty value ends the walk, unless the field inside has to be filled.
    if ((value === undefined || value === null) && !isRequired(inner)) return;
    walk(inner, value, path, missing);
  } else if (schema instanceof z.ZodDefault) {
    walk(schema.unwrap() as z.ZodType, value, path, missing);
  } else if (schema instanceof z.ZodPipe) {
    walk(schema.in as z.ZodType, value, path, missing);
  } else if (schema instanceof z.ZodLazy) {
    walk(schema.unwrap() as z.ZodType, value, path, missing);
  } else if (schema instanceof z.ZodObject) {
    if (!isRecord(value)) return;
    for (const [key, field] of Object.entries(schema.shape)) {
      walk(field as z.ZodType, value[key], [...path, key], missing);
    }
  } else if (schema instanceof z.ZodArray) {
    if (!Array.isArray(value)) return;
    value.forEach((item, index) =>
      walk(schema.element as z.ZodType, item, [...path, index], missing),
    );
  } else if (schema instanceof z.ZodRecord) {
    if (!isRecord(value)) return;
    for (const [key, item] of Object.entries(value)) {
      walk(schema.valueType as z.ZodType, item, [...path, key], missing);
    }
  } else if (schema instanceof z.ZodUnion) {
    // Blocks are a union by type: the first option that accepts the value describes it.
    const option = (schema.options as z.ZodType[]).find(
      (candidate) => candidate.safeParse(value).success,
    );
    if (option) walk(option, value, path, missing);
  }
}

function checkLocalized(
  value: unknown,
  required: boolean,
  path: (string | number)[],
  missing: MissingField[],
): void {
  if (!isRecord(value)) {
    if (required) missing.push(...LANGUAGES.map((language) => requiredIn(path, language)));
    return;
  }
  const empty = LANGUAGES.filter((language) => isEmpty(value[language]));
  if (empty.length === LANGUAGES.length) {
    if (required) missing.push(...empty.map((language) => requiredIn(path, language)));
    return;
  }
  for (const language of empty) missing.push({ path, language, reason: "translation" });
}

function checkImageAlts(
  value: Record<string, unknown>,
  path: (string | number)[],
  missing: MissingField[],
): void {
  for (const language of LANGUAGES) {
    // A parsed draft has a string in every language.
    if (markdownImages(String(value[language])).some((image) => image.alt === "")) {
      missing.push({ path, language, reason: "image_alt" });
    }
  }
}

function requiredIn(path: (string | number)[], language: Language): MissingField {
  return { path, language, reason: "required" };
}

function isRequired(schema: z.ZodType): boolean {
  const meta = contentRegistry.get(schema);
  return meta?.kind === "required" || (meta?.kind === "localized" && meta.required);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
