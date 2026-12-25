import { z } from "zod";
import type { ResolveContext } from "./common.ts";
import {
  DividerBlockSchema,
  ResolvedDividerBlockSchema,
  resolveDivider,
} from "./divider/schema.ts";
import {
  GalleryBlockSchema,
  galleryBlockUploads,
  ResolvedGalleryBlockSchema,
  resolveGallery,
} from "./gallery/schema.ts";
import {
  HeadingBlockSchema,
  ResolvedHeadingBlockSchema,
  resolveHeading,
} from "./heading/schema.ts";
import {
  ImageBlockSchema,
  imageBlockUploads,
  ResolvedImageBlockSchema,
  resolveImage,
} from "./image/schema.ts";
import {
  LinkButtonBlockSchema,
  ResolvedLinkButtonBlockSchema,
  resolveLinkButton,
} from "./link-button/schema.ts";
import {
  MarkdownBlockSchema,
  markdownBlockUploads,
  ResolvedMarkdownBlockSchema,
  resolveMarkdown,
} from "./markdown/schema.ts";
import {
  PropertyBlockSchema,
  ResolvedPropertyBlockSchema,
  resolveProperty,
} from "./property/schema.ts";
import { ResolvedTableBlockSchema, resolveTable, TableBlockSchema } from "./table/schema.ts";

/** Every block but columns: what a column may hold. */
export const INNER_BLOCK_SCHEMAS = [
  MarkdownBlockSchema,
  HeadingBlockSchema,
  ImageBlockSchema,
  GalleryBlockSchema,
  TableBlockSchema,
  LinkButtonBlockSchema,
  PropertyBlockSchema,
  DividerBlockSchema,
] as const;

export const InnerBlockSchema = z.discriminatedUnion("type", INNER_BLOCK_SCHEMAS);
export type InnerBlock = z.infer<typeof InnerBlockSchema>;

export const RESOLVED_INNER_BLOCK_SCHEMAS = [
  ResolvedMarkdownBlockSchema,
  ResolvedHeadingBlockSchema,
  ResolvedImageBlockSchema,
  ResolvedGalleryBlockSchema,
  ResolvedTableBlockSchema,
  ResolvedLinkButtonBlockSchema,
  ResolvedPropertyBlockSchema,
  ResolvedDividerBlockSchema,
] as const;

export const ResolvedInnerBlockSchema = z.discriminatedUnion("type", RESOLVED_INNER_BLOCK_SCHEMAS);
export type ResolvedInnerBlock = z.infer<typeof ResolvedInnerBlockSchema>;

/** A block in one language, or null when it has nothing to show. */
export function resolveInner(
  block: InnerBlock,
  context: ResolveContext,
): ResolvedInnerBlock | null {
  switch (block.type) {
    case "markdown":
      return resolveMarkdown(block, context);
    case "heading":
      return resolveHeading(block, context);
    case "image":
      return resolveImage(block, context);
    case "gallery":
      return resolveGallery(block, context);
    case "table":
      return resolveTable(block, context);
    case "link-button":
      return resolveLinkButton(block, context);
    case "property":
      return resolveProperty(block, context);
    case "divider":
      return resolveDivider(block);
  }
}

export function innerUploads(block: InnerBlock): string[] {
  switch (block.type) {
    case "markdown":
      return markdownBlockUploads(block);
    case "image":
      return imageBlockUploads(block);
    case "gallery":
      return galleryBlockUploads(block);
    default:
      return [];
  }
}
