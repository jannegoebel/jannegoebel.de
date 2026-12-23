import { z } from "zod";

export { both, DEFAULT_LANGUAGE, LANGUAGES, type Language, type Localized } from "./languages.ts";

/**
 * What the completeness check needs to know about a field. Kept in its own registry, so that
 * `.optional()` or `.nullable()` around a field keep it; `.meta()` on the field itself would make
 * a copy without it, so the OpenAPI ids go on the surrounding objects instead.
 */
export type ContentMeta =
  | { kind: "localized"; required: boolean; markdown: boolean }
  | { kind: "required" };

export const contentRegistry = z.registry<ContentMeta>();

/**
 * `{ de, en }` of the same schema. Drafts may leave a language empty; publishing needs both, or
 * neither if the field is optional (see `missingFields`).
 */
export function localized<T extends z.ZodType>(
  schema: T,
  options: { required?: boolean; markdown?: boolean } = {},
) {
  const object = z.object({ de: schema, en: schema });
  contentRegistry.add(object, {
    kind: "localized",
    required: options.required ?? false,
    markdown: options.markdown ?? false,
  });
  return object;
}

/** A localized text of at most `max` characters, trimmed. */
export function localizedText(max: number, options: { required?: boolean } = {}) {
  return localized(z.string().trim().max(max), options);
}

/**
 * A field that publishing needs filled, such as the URL of a link button or the upload of an image
 * block. Put it around `.nullable()`, not inside, so an empty value is seen.
 */
export function required<T extends z.ZodType>(schema: T): T {
  contentRegistry.add(schema, { kind: "required" });
  return schema;
}
