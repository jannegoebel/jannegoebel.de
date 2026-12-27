import { z } from "zod";

/**
 * Where an icon comes from: brands from Simple Icons, signs from Lucide, and `custom` for the few
 * the code brings itself because neither set has them.
 */
export const ICON_SETS = ["simple-icons", "lucide", "custom"] as const;
export type IconSet = (typeof ICON_SETS)[number];

/** An icon as documents store it. */
export const IconRefSchema = z
  .strictObject({ set: z.enum(ICON_SETS), name: z.string().min(1).max(80) })
  .meta({ id: "IconRef", description: "An icon by its set and name, e.g. lucide and mail" });
export type IconRef = z.infer<typeof IconRefSchema>;

/** What `d` may hold: commands and numbers, so it can never carry markup or a URL. */
export const PATH_DATA = /^[MmLlHhVvCcSsQqTtAaZz0-9eE.,\s+-]+$/;

const drawing = {
  style: z.enum(["fill", "line"]).meta({
    description: "`fill`: areas; `line`: strokes of width 2 with round caps and joins",
  }),
  paths: z
    .array(z.string().regex(PATH_DATA))
    .min(1)
    .meta({ description: "The `d` of each path, on a grid of 24 × 24" }),
};

export const IconSchema = z
  .object({
    set: z.enum(ICON_SETS),
    name: z.string(),
    title: z
      .string()
      .meta({ description: "How the set calls it, for tooltips and screen readers" }),
    ...drawing,
  })
  .meta({ id: "Icon" });
export type Icon = z.infer<typeof IconSchema>;

export const PublicIconSchema = z
  .object(drawing)
  .meta({ id: "PublicIcon", description: "An icon to draw as inline SVG" });
export type PublicIcon = z.infer<typeof PublicIconSchema>;

/** From how many characters on a search looks for icons. */
export const MIN_ICON_SEARCH = 2;
/** Hits per set, the best first. */
export const MAX_ICON_HITS = 24;

export const IconQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(60)
    .default("")
    .meta({
      description: `At least ${MIN_ICON_SEARCH} characters; with fewer, the icons contacts usually need`,
    }),
});
