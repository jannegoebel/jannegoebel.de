import { LocalIdSchema } from "@jg/content";
import { z } from "zod";

export const DIVIDER_KINDS = ["line", "space"] as const;
export const DIVIDER_SIZES = ["s", "m", "l"] as const;

/** A line for a change of topic, or space for the rhythm; the size applies to space. */
export const DividerBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("divider"),
  kind: z.enum(DIVIDER_KINDS),
  size: z.enum(DIVIDER_SIZES),
});
export type DividerBlock = z.infer<typeof DividerBlockSchema>;

export const ResolvedDividerBlockSchema = DividerBlockSchema.extend({ id: z.string() });
export type ResolvedDividerBlock = z.infer<typeof ResolvedDividerBlockSchema>;

export function resolveDivider(block: DividerBlock): ResolvedDividerBlock {
  return block;
}
