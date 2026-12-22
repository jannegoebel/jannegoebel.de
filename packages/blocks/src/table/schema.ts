import { LocalIdSchema, localizedText } from "@jg/content";
import { z } from "zod";
import type { ResolveContext } from "../common.ts";

export const TABLE_LIMITS = { rows: 200, columns: 12, cell: 500 } as const;

/** A grid of localized cells; the first row is the head. Every row has the same length. */
export const TableBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("table"),
  rows: z
    .array(z.array(localizedText(TABLE_LIMITS.cell)).max(TABLE_LIMITS.columns))
    .max(TABLE_LIMITS.rows)
    .refine((rows) => rows.every((row) => row.length === rows[0]?.length), {
      error: "Every row needs the same number of cells",
    }),
});
export type TableBlock = z.infer<typeof TableBlockSchema>;

export const ResolvedTableBlockSchema = z.object({
  id: z.string(),
  type: z.literal("table"),
  head: z.array(z.string()),
  rows: z.array(z.array(z.string())),
});
export type ResolvedTableBlock = z.infer<typeof ResolvedTableBlockSchema>;

/** Rows and columns that are empty in both languages are dropped; nothing left, no table. */
export function resolveTable(
  block: TableBlock,
  context: ResolveContext,
): ResolvedTableBlock | null {
  const filled = (cell: { de: string; en: string }) => Boolean(cell.de || cell.en);
  const rows = block.rows.filter((row) => row.some(filled));
  const width = rows[0]?.length ?? 0;
  const columns = [...Array(width).keys()].filter((column) =>
    rows.some((row) => filled(row[column]!)),
  );
  if (columns.length === 0) return null;
  const [head, ...body] = rows.map((row) =>
    columns.map((column) => row[column]![context.language]),
  );
  return { id: block.id, type: "table", head: head!, rows: body };
}
