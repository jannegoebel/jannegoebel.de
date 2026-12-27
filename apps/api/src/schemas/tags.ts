import { z } from "zod";

/** The tags of an entry: the same in both languages, each once. */
export const TagsSchema = z
  .array(z.string().trim().min(1, "required").max(40))
  .max(20)
  .refine((tags) => new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length, {
    error: "tag_duplicate",
  })
  .meta({ description: "The same in both languages, without `#`" });
