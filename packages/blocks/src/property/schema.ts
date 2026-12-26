import {
  displayProperty,
  LocalIdSchema,
  type PropertyDisplay,
  PropertyDisplaySchema,
} from "@jg/content";
import { z } from "zod";
import type { ResolveContext } from "../common.ts";

/** Shows one of the collection's properties for this subpage; only in multitons. */
export const PropertyBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("property"),
  property: LocalIdSchema,
});
export type PropertyBlock = z.infer<typeof PropertyBlockSchema>;

export const ResolvedPropertyBlockSchema = z.object({
  id: z.string(),
  type: z.literal("property"),
  name: z.string(),
  display: PropertyDisplaySchema,
});
export type ResolvedPropertyBlock = z.infer<typeof ResolvedPropertyBlockSchema>;

/** Nothing when the property is gone, has no value, or is an image; in a template its name. */
export function resolveProperty(
  block: PropertyBlock,
  context: ResolveContext,
): ResolvedPropertyBlock | null {
  const definition = context.properties?.definitions.find(({ id }) => id === block.property);
  if (!definition || definition.type === "image") return null;
  const { values } = context.properties!;
  const display: PropertyDisplay | null = values
    ? displayProperty(definition, values[definition.id], context.language)
    : { kind: "text", text: "" };
  if (!display) return null;
  return { id: block.id, type: "property", name: definition.name[context.language], display };
}
