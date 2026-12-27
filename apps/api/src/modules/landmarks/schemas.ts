import { DaySchema, type Localized, UploadIdSchema } from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import { ImageSchema, PublicImageSchema } from "../../schemas/image.ts";
import { type Location, LocationSchema, PublicLocationSchema } from "../../schemas/location.ts";
import { TagsSchema } from "../../schemas/tags.ts";

/** As many as a gallery has at most. */
export const MAX_LANDMARK_IMAGES = 60;

/** Text in both languages: landmarks have no draft, so nothing may be half filled. */
const both = (max: number) => {
  const text = z.string().trim().min(1, "required").max(max);
  return z.strictObject({ de: text, en: text });
};

export const LandmarkInputSchema = z
  .strictObject({
    name: both(120),
    location: LocationSchema,
    date: DaySchema.nullable(),
    tags: TagsSchema,
    images: z
      .array(
        z.strictObject({
          image: UploadIdSchema.meta({ description: "An upload with the purpose `image`" }),
          alt: both(200),
        }),
      )
      .min(1, "required")
      .max(MAX_LANDMARK_IMAGES)
      .meta({ description: "In the order they are shown; the first stands for the landmark" }),
  })
  .meta({ id: "LandmarkFields" });
export type LandmarkInput = z.infer<typeof LandmarkInputSchema>;

export const LandmarkParamsSchema = z.object({ id: z.string() });

const LocalizedTextSchema = z.object({ de: z.string(), en: z.string() });
const shared = {
  id: z.string(),
  name: LocalizedTextSchema,
  date: z.string().nullable().meta({ description: "The day of the visit, `2026-09-14`" }),
  tags: z.array(z.string()),
};

export const LandmarkSchema = z
  .object({
    ...shared,
    location: LocationSchema,
    images: z.array(z.object({ image: ImageSchema, alt: LocalizedTextSchema })),
    createdAt: z.iso.datetime(),
    updatedAt: z.iso.datetime(),
  })
  .meta({ id: "Landmark" });
export type Landmark = z.infer<typeof LandmarkSchema>;

export const PublicLandmarksSchema = z
  .object({
    landmarks: z
      .array(
        z.object({
          ...shared,
          location: PublicLocationSchema,
          images: z.array(z.object({ image: PublicImageSchema, alt: LocalizedTextSchema })),
        }),
      )
      .meta({ description: "Newest first; those without a date at the end" }),
  })
  .meta({ id: "PublicLandmarks" });
export type PublicLandmarks = z.infer<typeof PublicLandmarksSchema>;

export type LandmarkDocument = {
  _id: ObjectId;
  name: Localized<string>;
  location: Location;
  date: string | null;
  tags: string[];
  images: { image: string; alt: Localized<string> }[];
  createdAt: Date;
  updatedAt: Date;
};

/** The reference of a landmark's images, as `uploads.sync` takes it. */
export const landmarkRef = (id: ObjectId) => `landmark:${id.toHexString()}`;
