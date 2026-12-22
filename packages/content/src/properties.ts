import { z } from "zod";
import { DaySchema, LocalIdSchema, UploadIdSchema } from "./ids.ts";
import { both, localizedText } from "./localized.ts";

export const PROPERTY_TYPES = [
  "text",
  "select",
  "date",
  "url",
  "number",
  "boolean",
  "image",
] as const;
export type PropertyType = (typeof PROPERTY_TYPES)[number];

/** The dot of a select option, as `signal-*` in both design systems. */
export const SIGNAL_COLORS = [
  "red",
  "red-soft",
  "green",
  "green-soft",
  "neutral",
  "muted",
] as const;
export type SignalColor = (typeof SIGNAL_COLORS)[number];

export const PROPERTY_LIMITS = { name: 60, optionLabel: 60, text: 200, options: 30 } as const;

/**
 * An option of a select property. Its label is localized; without `translatable` the dashboard
 * shows one field and writes the same text into both languages.
 */
export const SelectOptionSchema = z.object({
  id: LocalIdSchema,
  label: localizedText(PROPERTY_LIMITS.optionLabel, { required: true }),
  color: z.enum(SIGNAL_COLORS),
});
export type SelectOption = z.infer<typeof SelectOptionSchema>;

const base = {
  id: LocalIdSchema,
  name: localizedText(PROPERTY_LIMITS.name, { required: true }),
};

/** A property a multiton defines for its subpages. The type never changes once it exists. */
export const PropertyDefinitionSchema = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("text"), translatable: z.boolean() }),
  z.object({
    ...base,
    type: z.literal("select"),
    translatable: z.boolean(),
    options: z
      .array(SelectOptionSchema)
      .max(PROPERTY_LIMITS.options)
      .refine(uniqueIds, { error: "Option ids must be unique" }),
  }),
  z.object({ ...base, type: z.literal("date") }),
  z.object({ ...base, type: z.literal("url") }),
  z.object({ ...base, type: z.literal("number") }),
  z.object({ ...base, type: z.literal("boolean") }),
  z.object({ ...base, type: z.literal("image") }),
]);
export type PropertyDefinition = z.infer<typeof PropertyDefinitionSchema>;

export const PropertyDefinitionsSchema = z
  .array(PropertyDefinitionSchema)
  .refine(uniqueIds, { error: "Property ids must be unique" });

function uniqueIds(items: { id: string }[]): boolean {
  return new Set(items.map((item) => item.id)).size === items.length;
}

const HttpUrlSchema = z.url({ protocol: /^https?$/, hostname: z.regexes.domain });

/** The schema of one property's value on a page; `null` is no value and appears nowhere. */
export function propertyValueSchema(definition: PropertyDefinition): z.ZodType {
  switch (definition.type) {
    case "text":
      return (
        definition.translatable
          ? localizedText(PROPERTY_LIMITS.text)
          : z.string().trim().max(PROPERTY_LIMITS.text)
      ).nullable();
    case "select": {
      const ids = definition.options.map((option) => option.id);
      return z
        .string()
        .refine((id) => ids.includes(id), { error: "Unknown option" })
        .nullable();
    }
    case "date":
      return DaySchema.nullable();
    case "url":
      return HttpUrlSchema.nullable();
    case "number":
      return z.number().nullable();
    case "boolean":
      return z.boolean().nullable();
    case "image":
      return UploadIdSchema.nullable();
  }
}

/**
 * The values of a page for its collection's properties: one optional entry per definition, and
 * nothing else. Values of a deleted property or option are dropped before this runs.
 */
export function propertyValuesSchema(definitions: PropertyDefinition[]) {
  return z.strictObject(
    Object.fromEntries(
      definitions.map((definition) => [definition.id, propertyValueSchema(definition).optional()]),
    ),
  );
}

export type PropertyValues = Record<string, unknown>;

/**
 * The values as they fit the current definitions: what the API stores in drafts when a definition
 * changes. Values of deleted properties and options go; a text keeps its words when `translatable`
 * is switched (one text into both languages, or the German one).
 */
export function pruneValues(
  values: PropertyValues,
  definitions: PropertyDefinition[],
): PropertyValues {
  const kept: PropertyValues = {};
  for (const definition of definitions) {
    let value = values[definition.id];
    if (value === undefined) continue;
    if (definition.type === "text") value = convertText(value, definition.translatable);
    if (propertyValueSchema(definition).safeParse(value).success) kept[definition.id] = value;
  }
  return kept;
}

function convertText(value: unknown, translatable: boolean): unknown {
  if (translatable && typeof value === "string") return both(value);
  if (!translatable && typeof value === "object" && value !== null && "de" in value) {
    return (value as { de: unknown }).de;
  }
  return value;
}

/** The uploads that `image` properties refer to, for `uploads.sync`. */
export function propertyUploads(
  values: PropertyValues,
  definitions: PropertyDefinition[],
): string[] {
  return definitions
    .filter((definition) => definition.type === "image")
    .map((definition) => values[definition.id])
    .filter((id): id is string => typeof id === "string");
}
