import type { APIRoute } from "astro";
import { WEBSITE_URL } from "astro:env/server";
import { apiCache, dataOf, getNavigation, getSitemap } from "../lib/api/client.ts";
import { moduleSitemap } from "../lib/modules.ts";
import { sitemapXml } from "../lib/seo.ts";

/**
 * Every published page in both languages: home, the visible module tabs and legal texts, and the pages of the
 * collections from the API, through the cache.
 */
export const GET: APIRoute = async () => {
  try {
    const [navigation, { entries }] = await Promise.all([
      apiCache.get("navigation", () => dataOf(getNavigation({ throwOnError: true }))),
      apiCache.get("sitemap", () => dataOf(getSitemap({ throwOnError: true }))),
    ]);
    const xml = sitemapXml([...moduleSitemap(navigation), ...entries], WEBSITE_URL);
    return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
  } catch (error) {
    console.error("sitemap_unavailable", error instanceof Error ? error.message : error);
    return new Response(null, { status: 503, headers: { "Retry-After": "60" } });
  }
};
