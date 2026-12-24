/**
 * The blocks as data, without React: what the API stores and checks, and what it hands the
 * website after resolving. Renderers are in `@jg/blocks/render`.
 */
import {
  type PropertyDefinition,
  propertyValuesSchema,
  SingletonMetaSchema,
  SubpageMetaSchema,
} from "@jg/content";
import { z } from "zod";
import {
  ColumnsBlockSchema,
  columnsUploads,
  ResolvedColumnsBlockSchema,
  resolveColumns,
} from "./columns/schema.ts";
import type { ResolveContext } from "./common.ts";
import {
  INNER_BLOCK_SCHEMAS,
  innerUploads,
  RESOLVED_INNER_BLOCK_SCHEMAS,
  resolveInner,
} from "./inner.ts";

export { isExternal, type ResolveContext, ResolvedImageSchema } from "./common.ts";
export * from "./columns/schema.ts";
export * from "./divider/schema.ts";
export * from "./gallery/schema.ts";
export * from "./heading/schema.ts";
export * from "./image/schema.ts";
export * from "./inner.ts";
export * from "./link-button/schema.ts";
export * from "./markdown/schema.ts";
export * from "./property/schema.ts";
export * from "./table/schema.ts";

export const PAGE_BLOCK_LIMIT = 100;

export const BlockSchema = z.discriminatedUnion("type", [
  ...INNER_BLOCK_SCHEMAS,
  ColumnsBlockSchema,
]);
export type Block = z.infer<typeof BlockSchema>;
export type BlockType = Block["type"];

/** The blocks of a page or template, in order, with unique ids. */
export const BlocksSchema = z
  .array(BlockSchema)
  .max(PAGE_BLOCK_LIMIT)
  .refine((blocks) => duplicateBlockIds(blocks).length === 0, {
    error: "Block ids must be unique",
  });

/**
 * A page's content as its kind and its collection's properties allow: what the API stores, and
 * what the API and the dashboard find missing fields in.
 */
export function pageContentSchema(
  kind: "singleton" | "subpage",
  definitions: PropertyDefinition[],
) {
  return z.object({
    meta: kind === "singleton" ? SingletonMetaSchema : SubpageMetaSchema,
    blocks: BlocksSchema,
    properties: kind === "singleton" ? z.strictObject({}) : propertyValuesSchema(definitions),
  });
}

export const ResolvedBlockSchema = z.discriminatedUnion("type", [
  ...RESOLVED_INNER_BLOCK_SCHEMAS,
  ResolvedColumnsBlockSchema,
]);
export type ResolvedBlock = z.infer<typeof ResolvedBlockSchema>;

/** The blocks in one language with nothing left to look up; empty ones are left out. */
export function resolveBlocks(blocks: Block[], context: ResolveContext): ResolvedBlock[] {
  return blocks.flatMap(
    (block) =>
      (block.type === "columns" ? resolveColumns(block, context) : resolveInner(block, context)) ??
      [],
  );
}

/** Every upload the blocks refer to, each once, for `uploads.sync`. */
export function blocksUploads(blocks: Block[]): string[] {
  const ids = blocks.flatMap((block) =>
    block.type === "columns" ? columnsUploads(block) : innerUploads(block),
  );
  return [...new Set(ids)];
}

/** The properties property blocks show: none allowed outside multitons, only known ones in them. */
export function blocksProperties(blocks: Block[]): string[] {
  const inner = blocks.flatMap((block) =>
    block.type === "columns" ? block.columns.flat() : [block],
  );
  return [
    ...new Set(inner.flatMap((block) => (block.type === "property" ? [block.property] : []))),
  ];
}

/** Ids within a page are unique; the dashboard and drag and drop rely on it. */
export function duplicateBlockIds(blocks: Block[]): string[] {
  const ids = blocks.flatMap((block) => [
    block.id,
    ...(block.type === "columns" ? block.columns.flat().map((inner) => inner.id) : []),
  ]);
  return [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
}
