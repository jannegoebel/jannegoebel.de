import { z } from "zod";
import { MAX_CARD_PROPERTIES } from "./constants.ts";
import { LocalIdSchema } from "./ids.ts";
import type { PropertyDefinition, PropertyType } from "./properties.ts";

export { MAX_CARD_PROPERTIES } from "./constants.ts";

const DirectionSchema = z.enum(["asc", "desc"]);

/**
 * How an overview lists its subpages. `manual` follows the order set in the dashboard, `date` the
 * publication date, `property` a select (in the order of its options), date or number property.
 */
export const ListSettingsSchema = z.object({
  sort: z.discriminatedUnion("by", [
    z.object({ by: z.literal("manual") }),
    z.object({ by: z.literal("date"), direction: DirectionSchema }),
    z.object({ by: z.literal("property"), property: LocalIdSchema, direction: DirectionSchema }),
  ]),
  /** Shown on tiles and strips, and in the head of a subpage. */
  cardProperties: z.array(LocalIdSchema).max(MAX_CARD_PROPERTIES),
  /** An `image` property for tiles, strips and the logo in a subpage's head; else the cover. */
  cardImage: LocalIdSchema.nullable(),
  /** A `select` property whose options filter the overview. */
  filter: LocalIdSchema.nullable(),
});
export type ListSettings = z.infer<typeof ListSettingsSchema>;

/** A new multiton's settings: newest first, nothing on the cards. */
export const DEFAULT_LIST_SETTINGS: ListSettings = {
  sort: { by: "date", direction: "desc" },
  cardProperties: [],
  cardImage: null,
  filter: null,
};

export type ListSettingsProblem = {
  field: "sort" | "cardProperties" | "cardImage" | "filter";
  property: string;
  reason: "unknown_property" | "wrong_type" | "duplicate";
};

const ALLOWED: Record<ListSettingsProblem["field"], readonly PropertyType[]> = {
  sort: ["select", "date", "number"],
  cardProperties: ["text", "select", "date", "url", "number", "boolean"],
  cardImage: ["image"],
  filter: ["select"],
};

/** What in the settings does not fit the collection's properties; empty if all is well. */
export function listSettingsProblems(
  settings: ListSettings,
  definitions: PropertyDefinition[],
): ListSettingsProblem[] {
  const types = new Map(definitions.map((definition) => [definition.id, definition.type]));
  const problems: ListSettingsProblem[] = [];
  const check = (field: ListSettingsProblem["field"], property: string) => {
    const type = types.get(property);
    if (!type) problems.push({ field, property, reason: "unknown_property" });
    else if (!ALLOWED[field].includes(type))
      problems.push({ field, property, reason: "wrong_type" });
  };

  if (settings.sort.by === "property") check("sort", settings.sort.property);
  const seen = new Set<string>();
  for (const property of settings.cardProperties) {
    if (seen.has(property))
      problems.push({ field: "cardProperties", property, reason: "duplicate" });
    seen.add(property);
    check("cardProperties", property);
  }
  if (settings.cardImage) check("cardImage", settings.cardImage);
  if (settings.filter) check("filter", settings.filter);
  return problems;
}

/**
 * The settings after properties were deleted: references to them go, a sort by a deleted property
 * falls back to the date.
 */
export function pruneListSettings(
  settings: ListSettings,
  definitions: PropertyDefinition[],
): ListSettings {
  const ids = new Set(definitions.map((definition) => definition.id));
  const keep = (id: string | null) => (id !== null && ids.has(id) ? id : null);
  const sort =
    settings.sort.by === "property" && !ids.has(settings.sort.property)
      ? DEFAULT_LIST_SETTINGS.sort
      : settings.sort;
  return {
    sort,
    cardProperties: settings.cardProperties.filter((id) => ids.has(id)),
    cardImage: keep(settings.cardImage),
    filter: keep(settings.filter),
  };
}
