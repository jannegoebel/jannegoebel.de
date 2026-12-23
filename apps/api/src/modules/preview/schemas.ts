import { z } from "zod";

/** A path of the website: one slash at the start, no query, no fragment. */
export const WebsitePathSchema = z
  .string()
  .max(500)
  .regex(/^\/(?!\/)[^\s?#]*$/)
  .meta({ description: "A path of the website, e.g. `/en/projects/personal-v2`" });

export const PreviewTokenInputSchema = z
  .strictObject({
    path: WebsitePathSchema.optional().meta({
      description: "Where the website opens; `/` if left out",
    }),
  })
  .meta({ id: "PreviewTokenFields" });
export type PreviewTokenInput = z.infer<typeof PreviewTokenInputSchema>;

export const PreviewTokenSchema = z
  .object({
    url: z.string().meta({ description: "Opens the path on the website in draft mode" }),
    expiresAt: z.iso.datetime(),
  })
  .meta({ id: "PreviewToken" });
export type PreviewToken = z.infer<typeof PreviewTokenSchema>;
