// Where the fields of a page are; light, without the schemas.

/** The tab a field is on: blocks on Content, metadata and properties on Settings. */
export const tabOf = (path: string): "content" | "settings" =>
  path.startsWith("blocks.") ? "content" : "settings";

/** The element "Go to field" focuses: the input of a field, the card of a block. */
export function fieldId(path: string): string {
  const [first, index] = path.split(".");
  if (first === "blocks") return `page-blocks-${index}`;
  return `page-${path.replaceAll(".", "-")}`;
}
