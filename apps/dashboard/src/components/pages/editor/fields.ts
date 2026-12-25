// Where the fields of a page are; light, without the schemas.

/** The tab a field is on: blocks on Content, metadata and properties on Settings. */
export const tabOf = (path: string): "content" | "settings" =>
  path.startsWith("blocks.") ? "content" : "settings";

/**
 * The element of a field, by its path without language: `blocks.3.alt` is `page-blocks-3-alt`.
 * A block's card is `page-blocks-3`, so "Go to field" can fall back to it.
 */
export const fieldId = (path: string): string => `page-${path.replaceAll(".", "-")}`;
