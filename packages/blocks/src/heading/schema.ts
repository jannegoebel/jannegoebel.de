import { LocalIdSchema, localizedText } from "@jg/content";
import { z } from "zod";
import type { ResolveContext } from "../common.ts";

/** A section heading, H2 to H4: the page title is the only H1. */
export const HeadingBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("heading"),
  text: localizedText(200, { required: true }),
  level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
});
export type HeadingBlock = z.infer<typeof HeadingBlockSchema>;

export const ResolvedHeadingBlockSchema = z.object({
  id: z.string(),
  type: z.literal("heading"),
  text: z.string(),
  level: z.union([z.literal(2), z.literal(3), z.literal(4)]),
  /** The id of the heading, for links to it. */
  anchor: z.string(),
});
export type ResolvedHeadingBlock = z.infer<typeof ResolvedHeadingBlockSchema>;

export function resolveHeading(
  block: HeadingBlock,
  context: ResolveContext,
): ResolvedHeadingBlock | null {
  const text = block.text[context.language];
  if (!text) return null;
  return { id: block.id, type: "heading", text, level: block.level, anchor: context.anchors(text) };
}
