import { UploadIdSchema } from "@jg/content";
import type { ObjectId } from "mongodb";
import { z } from "zod";
import { ImageSchema, PublicImageSchema } from "../../schemas/image.ts";

export const ProfileImageInputSchema = z
  .strictObject({
    upload: UploadIdSchema.meta({ description: "A ready upload with the purpose `profile-image`" }),
  })
  .meta({ id: "ProfileImageFields" });

export const ProfileImageParamsSchema = z.object({ id: z.string() });

export const ProfileImageSchema = z
  .object({ id: z.string(), image: ImageSchema, createdAt: z.iso.datetime() })
  .meta({ id: "ProfileImage" });
export type ProfileImage = z.infer<typeof ProfileImageSchema>;

export const PublicProfileImagesSchema = z
  .object({
    images: z.array(PublicImageSchema).meta({ description: "Newest first; the website picks one" }),
  })
  .meta({ id: "PublicProfileImages" });
export type PublicProfileImages = z.infer<typeof PublicProfileImagesSchema>;

/** Has its upload's id, so adding the same upload again changes nothing. */
export type ProfileImageDocument = { _id: ObjectId; createdAt: Date };

/** The reference of a profile image, as `uploads.sync` takes it. */
export const profileImageRef = (id: ObjectId) => `profile-image:${id.toHexString()}`;
