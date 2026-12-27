import { LEGAL_PAGE_KEYS, SORTABLE_MODULES } from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";

const SortableModuleSchema = z.enum(SORTABLE_MODULES as [string, ...string[]]);
const LocalizedTextSchema = z.object({ de: z.string(), en: z.string() });

export const NavigationEntrySchema = z
  .discriminatedUnion("kind", [
    z.object({
      kind: z.literal("module"),
      key: SortableModuleSchema,
      label: LocalizedTextSchema,
      slug: LocalizedTextSchema,
      visible: z.boolean(),
    }),
    z.object({
      kind: z.literal("collection"),
      id: z.string(),
      key: z.string(),
      type: z.enum(["singleton", "multiton"]),
      label: LocalizedTextSchema,
      slug: LocalizedTextSchema,
      visible: z.boolean(),
    }),
  ])
  .meta({ id: "NavigationEntry" });
export type NavigationEntry = z.infer<typeof NavigationEntrySchema>;

export const NavigationSchema = z
  .object({
    entries: z.array(NavigationEntrySchema).meta({
      description: "Module tabs and collections in their order; Home stays at the edge, outside",
    }),
  })
  .meta({ id: "Navigation" });
export type Navigation = z.infer<typeof NavigationSchema>;

export const NavigationInputSchema = z
  .strictObject({
    entries: z.array(
      z.discriminatedUnion("kind", [
        z.strictObject({ kind: z.literal("module"), key: z.string(), visible: z.boolean() }),
        z.strictObject({ kind: z.literal("collection"), id: z.string(), visible: z.boolean() }),
      ]),
    ),
  })
  .meta({ id: "NavigationOrder", description: "Every entry of the navigation, in its new order" });
export type NavigationInput = z.infer<typeof NavigationInputSchema>;

export const PublicNavigationSchema = z
  .object({
    entries: z.array(
      z.object({
        kind: z.enum(["module", "collection"]),
        key: z.string().meta({ description: "The module's or the collection's key" }),
        label: LocalizedTextSchema,
        path: LocalizedTextSchema.meta({ description: "`/lebenslauf` and `/en/resume`" }),
      }),
    ),
    legalPages: z.array(z.enum(LEGAL_PAGE_KEYS)).meta({
      description: "The legal texts that are published, in the footer's order",
    }),
  })
  .meta({
    id: "PublicNavigation",
    description:
      "The visible entries in their order, and the published legal texts; Home and the contact page in the footer are the website's",
  });
export type PublicNavigation = z.infer<typeof PublicNavigationSchema>;

export type StoredEntry = { kind: "module"; key: string } | { kind: "collection"; id: ObjectId };

/** The one document of the navigation: the order, and whether each module tab shows. */
export type NavigationDocument = {
  _id: "main";
  entries: StoredEntry[];
  modules: Record<string, boolean>;
  updatedAt: Date;
};
