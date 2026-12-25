/** What the pages of collections compute, without Astro: paths, dates, the strips, the head. */
import type { Locale } from "../i18n/routes.ts";
import type { PublicBlock, PublicProperty } from "./api/public/types.gen.ts";

/** The path the API resolves: without a trailing slash, the root as `/`. */
export function pagePath(pathname: string): string {
  return pathname.replace(/\/+$/, "") || "/";
}

/** The cache key of a resolved path; each filter is an answer of its own. */
export function resolveKey(path: string, filter: string | null): string {
  return filter ? `resolve:${path}?filter=${filter}` : `resolve:${path}`;
}

/** The overview with a filter option, or without one for "all". */
export function filterHref(path: string, option: string | null): string {
  return option ? `${path}?filter=${encodeURIComponent(option)}` : path;
}

const DATE_FORMATS: Record<Locale, Intl.DateTimeFormat> = {
  de: new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeZone: "UTC" }),
  en: new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }),
};

/** A day (`2026-12-19`) as the page's language writes it: `19.12.2026`, `Dec 19, 2026`. */
export function formatDate(day: string, locale: Locale): string {
  return DATE_FORMATS[locale].format(new Date(`${day.slice(0, 10)}T00:00:00Z`));
}

/** Strips on a page of the overview: 5 up to 2xl, 10 from there. */
export const STRIPS_PER_PAGE = { narrow: 5, wide: 10 } as const;

/**
 * Empty strips that fill the last page: `always` of them on both widths, `wide` more where ten
 * make a page.
 */
export function stripFillers(count: number): { always: number; wide: number } {
  const fill = (size: number) => (size - (count % size)) % size;
  const always = fill(STRIPS_PER_PAGE.narrow);
  return { always, wide: fill(STRIPS_PER_PAGE.wide) - always };
}

export type HeadProperty = { property: PublicProperty; href: string | null };

/**
 * The card properties in a subpage's head. A URL links the first status, as a project's live
 * address links its state; without a status it stays a link of its own.
 */
export function headProperties(properties: PublicProperty[]): HeadProperty[] {
  const link = properties.find((property) => property.display.kind === "link");
  const status = properties.find((property) => property.display.kind === "status");
  if (!link || !status || link.display.kind !== "link") {
    return properties.map((property) => ({ property, href: null }));
  }
  const url = link.display.url;
  return properties
    .filter((property) => property !== link)
    .map((property) => ({ property, href: property === status ? url : null }));
}

/** Properties a card can show: a link cannot sit inside the card's own link. */
export function cardProperties(properties: PublicProperty[]): PublicProperty[] {
  return properties.filter((property) => property.display.kind !== "link");
}

/** Whether a page needs the lightbox: a gallery among its blocks, in columns too. */
export function hasGallery(blocks: PublicBlock[]): boolean {
  return blocks.some((block) =>
    block.type === "columns"
      ? block.columns.some((column) => column.some((inner) => inner.type === "gallery"))
      : block.type === "gallery",
  );
}

/**
 * How long a browser keeps a 301: it asks again each time, or a slug that is changed back would
 * send it in circles between both addresses. One found in draft mode is not kept at all.
 */
export function redirectCaching(preview: boolean): string {
  return preview ? "private, no-store" : "no-cache";
}

/**
 * The status and headers of a path's answer: 404 for nothing, 503 with a retry for an outage. A
 * draft goes neither into a search engine nor into a cache.
 */
export function responseFor(
  kind: string,
  preview = false,
): { status: number; headers: Record<string, string> } {
  const headers: Record<string, string> = preview
    ? { "X-Robots-Tag": "noindex", "Cache-Control": "private, no-store" }
    : {};
  if (kind === "unavailable") return { status: 503, headers: { ...headers, "Retry-After": "60" } };
  if (kind === "not_found" || kind === "refused") return { status: 404, headers };
  return { status: 200, headers };
}
