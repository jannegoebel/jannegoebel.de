import { LocalIdSchema } from "@jg/content";
import { z } from "zod";
import type { ResolveContext } from "../common.ts";
import {
  type InnerBlock,
  InnerBlockSchema,
  innerUploads,
  ResolvedInnerBlockSchema,
  resolveInner,
} from "../inner.ts";

export const COLUMN_BLOCK_LIMIT = 20;

/** Two or three columns of blocks, one level deep: no columns in columns. */
export const ColumnsBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("columns"),
  columns: z.array(z.array(InnerBlockSchema).max(COLUMN_BLOCK_LIMIT)).min(2).max(3),
});
export type ColumnsBlock = z.infer<typeof ColumnsBlockSchema>;

export const ResolvedColumnsBlockSchema = z.object({
  id: z.string(),
  type: z.literal("columns"),
  columns: z.array(z.array(ResolvedInnerBlockSchema)),
});
export type ResolvedColumnsBlock = z.infer<typeof ResolvedColumnsBlockSchema>;

/** Empty columns keep their place, so the others stay where they were; all empty, no block. */
export function resolveColumns(
  block: ColumnsBlock,
  context: ResolveContext,
): ResolvedColumnsBlock | null {
  const columns = block.columns.map((column) =>
    column.flatMap((inner) => resolveInner(inner, context) ?? []),
  );
  if (columns.every((column) => column.length === 0)) return null;
  return { id: block.id, type: "columns", columns };
}

export function columnsUploads(block: ColumnsBlock): string[] {
  return block.columns.flatMap((column) =>
    column.flatMap((inner: InnerBlock) => innerUploads(inner)),
  );
}
