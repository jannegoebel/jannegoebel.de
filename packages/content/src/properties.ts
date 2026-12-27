import { z } from "zod";
import { PROPERTY_LIMITS, SIGNAL_COLORS } from "./constants.ts";
import { DaySchema, LocalIdSchema, UploadIdSchema } from "./ids.ts";
import { both, type Language, type Localized, localizedText } from "./localized.ts";

export {
  PROPERTY_LIMITS,
  PROPERTY_TYPES,
  type PropertyType,
  SIGNAL_COLORS,
  type SignalColor,
} from "./constants.ts";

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

/** A link to a website: `http` or `https`, nothing else, such as `javascript:`. */
export const HttpUrlSchema = z.url({ protocol: /^https?$/, hostname: z.regexes.domain });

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

/** How a value appears on the website: a status dot, a short text, or a link. */
export const PropertyDisplaySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("status"), label: z.string(), color: z.enum(SIGNAL_COLORS) }),
  z.object({ kind: z.literal("text"), text: z.string() }),
  z.object({ kind: z.literal("link"), url: z.string() }),
]);
export type PropertyDisplay = z.infer<typeof PropertyDisplaySchema>;

const LOCALES: Record<Language, string> = { de: "de-DE", en: "en-US" };
const YES_NO: Record<Language, [string, string]> = { de: ["ja", "nein"], en: ["yes", "no"] };

/** Days are German ones: a page published at 00:30 in Berlin carries that day, not the one before. */
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" });

/** `2026-12-25` for a moment of that day in Berlin. */
export const dayOf = (date: Date): string => DAY.format(date);

/**
 * A day in the page's language: `19.12.2026`, `12/19/2026`. A draft being typed may hold a year
 * that is none (`20266-12-19`): it stays as it is.
 */
export function formatDay(day: string, language: Language): string {
  const date = new Date(`${day}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return day;
  return new Intl.DateTimeFormat(LOCALES[language], {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

/**
 * A value as the website shows it, in one language; null when there is nothing to show: no value,
 * an option that is gone, an empty text, or an image (images are the card image, not a property).
 */
export function displayProperty(
  definition: PropertyDefinition,
  value: unknown,
  language: Language,
): PropertyDisplay | null {
  if (value === null || value === undefined) return null;
  switch (definition.type) {
    case "select": {
      const option = definition.options.find((candidate) => candidate.id === value);
      return option ? { kind: "status", label: option.label[language], color: option.color } : null;
    }
    case "text": {
      const text = definition.translatable ? (value as Localized<string>)[language] : String(value);
      return text.trim() ? { kind: "text", text } : null;
    }
    case "date":
      return { kind: "text", text: formatDay(String(value), language) };
    case "number":
      return { kind: "text", text: new Intl.NumberFormat(LOCALES[language]).format(Number(value)) };
    case "boolean":
      return { kind: "text", text: YES_NO[language][value ? 0 : 1] };
    case "url":
      return { kind: "link", url: String(value) };
    case "image":
      return null;
  }
}
