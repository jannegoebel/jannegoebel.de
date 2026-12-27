/** What the contact page computes, without Astro. */
import type { PublicContact } from "./api/public/types.gen.ts";

/** One of `items`, another with every call; undefined when there is none. */
export function anyOf<T>(items: readonly T[], random: () => number = Math.random): T | undefined {
  return items[Math.floor(random() * items.length)];
}

/** Whether a contact method leads to a profile on another website: not a mail address or number. */
export const isProfile = (url: string) => URL.parse(url)?.protocol === "https:";

/** The profiles, for `sameAs`. */
export function profileUrls(methods: PublicContact["methods"]): string[] {
  return methods.map(({ url }) => url).filter(isProfile);
}
