import { LocalIdSchema, localizedText, UploadIdSchema } from "@jg/content";
import { z } from "zod";
import { type ResolveContext, ResolvedImageSchema } from "../common.ts";

export const GALLERY_LAYOUTS = ["grid", "carousel"] as const;
export const GALLERY_MAX_ITEMS = 60;

/** Several images as a square grid or a carousel; a click opens the lightbox. */
export const GalleryBlockSchema = z.object({
  id: LocalIdSchema,
  type: z.literal("gallery"),
  layout: z.enum(GALLERY_LAYOUTS),
  items: z
    .array(
      z.object({
        image: UploadIdSchema,
        alt: localizedText(200, { required: true }),
        caption: localizedText(300),
      }),
    )
    .max(GALLERY_MAX_ITEMS),
});
export type GalleryBlock = z.infer<typeof GalleryBlockSchema>;

export const ResolvedGalleryBlockSchema = z.object({
  id: z.string(),
  type: z.literal("gallery"),
  layout: z.enum(GALLERY_LAYOUTS),
  items: z.array(
    z.object({ image: ResolvedImageSchema, alt: z.string(), caption: z.string().nullable() }),
  ),
});
export type ResolvedGalleryBlock = z.infer<typeof ResolvedGalleryBlockSchema>;

export function resolveGallery(
  block: GalleryBlock,
  context: ResolveContext,
): ResolvedGalleryBlock | null {
  const items = block.items.flatMap((item) => {
    const image = context.images[item.image];
    if (!image) return [];
    const caption = item.caption[context.language];
    return [{ image, alt: item.alt[context.language], caption: caption || null }];
  });
  if (items.length === 0) return null;
  return { id: block.id, type: "gallery", layout: block.layout, items };
}

export function galleryBlockUploads(block: GalleryBlock): string[] {
  return block.items.map((item) => item.image);
}
