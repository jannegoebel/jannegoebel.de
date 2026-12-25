/**
 * Values without zod, for code that bundles them for the browser: the dashboard imports them
 * through `@jg/content/plain`.
 */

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

/** Values on the cards of an overview, and in the head of a subpage. */
export const MAX_CARD_PROPERTIES = 3;
