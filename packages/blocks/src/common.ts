import type { Language, PropertyDefinition, ResolvedImage } from "@jg/content";
import { z } from "zod";

/** An image as blocks get it: `PublicImage` of the API, smallest variant first. */
export const ResolvedImageSchema = z.object({
  url: z.string(),
  width: z.int(),
  height: z.int(),
  color: z.string().nullable(),
  variants: z.array(z.object({ width: z.int(), url: z.string() })),
});

/** What a block needs to become what the website renders: one language, everything looked up. */
export type ResolveContext = {
  language: Language;
  /** The page's uploads, by id; a block whose image is missing here is left out. */
  images: Record<string, ResolvedImage>;
  /** Unique heading ids, shared by heading blocks and Markdown (`createAnchors`). */
  anchors: (text: string) => string;
  /** The website, to tell own links from others. */
  siteUrl: string;
  /**
   * The collection's properties and the page's values; absent outside multitons. A template has
   * no values (null): its property blocks show the property's name.
   */
  properties?: { definitions: PropertyDefinition[]; values: Record<string, unknown> | null };
};

/** Whether a link leaves the website: then it opens in a new tab. */
export function isExternal(url: string, siteUrl: string): boolean {
  if (!/^https?:\/\//i.test(url) || !URL.canParse(url)) return false;
  return new URL(url).host !== new URL(siteUrl).host;
}

/** A link target a button may have: the web, mail, or a path of the website. */
export const LinkUrlSchema = z.union([
  z.literal(""),
  z.url({ protocol: /^https?$/, hostname: z.regexes.domain }),
  z.string().regex(/^mailto:[^\s@]+@[^\s@]+$/),
  z.string().regex(/^\/(?!\/)[^\s]*$/),
]);
