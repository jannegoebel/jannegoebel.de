import { LocalIdSchema, localizedText, required, UploadIdSchema } from "@jg/content";
import { z } from "zod";
import { type ResolveContext, ResolvedImageSchema } from "../common.ts";

/** How wide an image block is: the text column (80ch), wide (120ch) or the page. */
export const IMAGE_WIDTHS = ["text", "wide", "full"] as const;

/** One upload with alt text and an optional caption. */
export const ImageBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("image"),
  image: required(UploadIdSchema.nullable()),
  alt: localizedText(200, { required: true }),
  caption: localizedText(300),
  width: z.enum(IMAGE_WIDTHS),
});
export type ImageBlock = z.infer<typeof ImageBlockSchema>;

export const ResolvedImageBlockSchema = z.object({
  id: z.string(),
  type: z.literal("image"),
  image: ResolvedImageSchema,
  alt: z.string(),
  caption: z.string().nullable(),
  width: z.enum(IMAGE_WIDTHS),
});
export type ResolvedImageBlock = z.infer<typeof ResolvedImageBlockSchema>;

export function resolveImage(
  block: ImageBlock,
  context: ResolveContext,
): ResolvedImageBlock | null {
  const image = block.image ? context.images[block.image] : undefined;
  if (!image) return null;
  const caption = block.caption[context.language];
  return {
    id: block.id,
    type: "image",
    image,
    alt: block.alt[context.language],
    caption: caption || null,
    width: block.width,
  };
}

export function imageBlockUploads(block: ImageBlock): string[] {
  return block.image ? [block.image] : [];
}
