import { z } from "zod";
import { DaySchema, UploadIdSchema } from "./ids.ts";
import { localized, localizedText } from "./localized.ts";
import { DraftSlugSchema } from "./slug.ts";

/** Lengths the forms enforce and the website can rely on. */
export const TEXT_LIMITS = {
  title: 120,
  teaser: 300,
  seoTitle: 70,
  seoDescription: 160,
} as const;

/** Title and search metadata: what every page has, a singleton's included. */
const commonMeta = {
  title: localizedText(TEXT_LIMITS.title, { required: true }),
  seoTitle: localizedText(TEXT_LIMITS.seoTitle),
  seoDescription: localizedText(TEXT_LIMITS.seoDescription),
  ogImage: UploadIdSchema.nullable(),
};

/** The metadata of a singleton's page: the tab opens it, so it has no slug, date or teaser. */
export const SingletonMetaSchema = z.object(commonMeta);
export type SingletonMeta = z.infer<typeof SingletonMetaSchema>;

/**
 * The metadata of a subpage. Without `publishedAt` the day of the first publication counts;
 * without SEO texts the title and teaser, without OG image the cover.
 */
export const SubpageMetaSchema = z.object({
  ...commonMeta,
  slug: localized(DraftSlugSchema, { required: true }),
  teaser: localizedText(TEXT_LIMITS.teaser),
  cover: UploadIdSchema.nullable(),
  publishedAt: DaySchema.nullable(),
});
export type SubpageMeta = z.infer<typeof SubpageMetaSchema>;

/** The uploads a page's metadata refers to, for `uploads.sync`. */
export function metaUploads(meta: SingletonMeta | SubpageMeta): string[] {
  const ids = [meta.ogImage, "cover" in meta ? meta.cover : null];
  return ids.filter((id): id is string => id !== null);
}
