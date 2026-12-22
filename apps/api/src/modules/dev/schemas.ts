import { z } from "zod";
import { ImageSchema, PublicImageSchema } from "../../schemas/image.ts";

/** The upload the `/dev/image` pages of dashboard and website show. */
export const DEV_IMAGE_REF = "dev:image";

export const DevImageInputSchema = z
  .object({
    uploadId: z.string().nullable().meta({ description: "A ready upload, or null for none" }),
  })
  .meta({ id: "DevImageFields" });

export const DevImageSchema = z
  .object({ image: ImageSchema.nullable() })
  .meta({ id: "DevImage", description: "Only outside production" });

export const PublicDevImageSchema = z
  .object({ image: PublicImageSchema.nullable() })
  .meta({ id: "PublicDevImage", description: "Only outside production" });
