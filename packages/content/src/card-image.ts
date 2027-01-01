import type { PropertyType } from "./constants.ts";

/**
 * The `image` property the cards and the head of a subpage show as its logo: the chosen one, else
 * the collection's first, so a logo shows without a setting to be found first. Without list
 * settings there are no cards, and no card image.
 */
export const cardImageOf = (
  settings: { cardImage: string | null } | null,
  definitions: readonly { id: string; type: PropertyType }[],
): string | null =>
  settings && (settings.cardImage ?? definitions.find(({ type }) => type === "image")?.id ?? null);
