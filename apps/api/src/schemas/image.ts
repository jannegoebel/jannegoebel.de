import { z } from "zod";

/** An uploaded image as documents return it; stored as the upload's id. */
export const ImageSchema = z
  .object({
    id: z.string().meta({ description: "The upload's id, as documents store it" }),
    url: z.string().meta({ description: "The largest variant" }),
    width: z.int().meta({ description: "Of the largest variant, in pixels" }),
    height: z.int(),
    color: z
      .string()
      .regex(/^#[0-9a-f]{6}$/)
      .nullable()
      .meta({
        description: "The dominant color, shown while the image loads; null with transparency",
      }),
    variants: z
      .array(z.object({ width: z.int(), height: z.int(), url: z.string() }))
      .meta({ description: "Every size, smallest first; for `srcset`" }),
    og: z.string().nullable().meta({
      description: "A 1200 × 630 JPEG for link previews; null for uploads not yet reprocessed",
    }),
  })
  .meta({ id: "Image" });

export type Image = z.infer<typeof ImageSchema>;

/** The same for Consumers, without the upload's id. */
export const PublicImageSchema = ImageSchema.omit({ id: true }).meta({ id: "PublicImage" });

export type PublicImage = z.infer<typeof PublicImageSchema>;

/** An image as Consumers see it. */
export function toPublicImage({ id: _id, ...image }: Image): PublicImage {
  return image;
}
