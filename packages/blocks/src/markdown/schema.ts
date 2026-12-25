import { LocalIdSchema, localizedMarkdown, markdownUploads, renderMarkdown } from "@jg/content";
import { z } from "zod";
import type { ResolveContext } from "../common.ts";

/** Text with headings, lists, links, code, tables and images from uploads. */
export const MarkdownBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("markdown"),
  source: localizedMarkdown(),
});
export type MarkdownBlock = z.infer<typeof MarkdownBlockSchema>;

export const ResolvedMarkdownBlockSchema = z.object({
  id: z.string(),
  type: z.literal("markdown"),
  /** Safe HTML from `renderMarkdown`. */
  html: z.string(),
});
export type ResolvedMarkdownBlock = z.infer<typeof ResolvedMarkdownBlockSchema>;

export function resolveMarkdown(
  block: MarkdownBlock,
  context: ResolveContext,
): ResolvedMarkdownBlock | null {
  const source = block.source[context.language];
  if (!source.trim()) return null;
  const html = renderMarkdown(source, {
    language: context.language,
    images: context.images,
    anchors: context.anchors,
    siteUrl: context.siteUrl,
    idPrefix: `${block.id}-`,
  });
  return { id: block.id, type: "markdown", html };
}

export function markdownBlockUploads(block: MarkdownBlock): string[] {
  return [...markdownUploads(block.source.de), ...markdownUploads(block.source.en)];
}
