import type { APIRoute } from "astro";
import { WEBSITE_URL } from "astro:env/server";
import { moduleAlternates } from "../i18n/routes.ts";
import { apiCache, dataOf, getSitemap } from "../lib/api/client.ts";
import { sitemapXml } from "../lib/seo.ts";

/**
 * Every published page in both languages: home, which the website has itself, and the pages of
 * the collections from the API, through the cache. The module tabs join as their modules arrive.
 */
export const GET: APIRoute = async () => {
  try {
    const { entries } = await apiCache.get("sitemap", () =>
      dataOf(getSitemap({ throwOnError: true })),
    );
    const xml = sitemapXml(
      [{ alternates: moduleAlternates("home"), lastModifiedAt: null }, ...entries],
      WEBSITE_URL,
    );
    return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
  } catch (error) {
    console.error("sitemap_unavailable", error instanceof Error ? error.message : error);
    return new Response(null, { status: 503, headers: { "Retry-After": "60" } });
  }
};
