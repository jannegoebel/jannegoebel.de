/** The navigation for pages that did not get it from `resolve`. */
import { apiCache, dataOf, getNavigation, type PublicNavigation } from "./client.ts";

/**
 * The navigation through the cache. Without the API and without an answer from the last 24 hours
 * it is empty: a page that can still be shown keeps Home as its way back.
 */
export async function loadNavigation(): Promise<PublicNavigation> {
  try {
    return await apiCache.get("navigation", () => dataOf(getNavigation({ throwOnError: true })));
  } catch (error) {
    console.error("navigation_unavailable", error instanceof Error ? error.message : error);
    return { entries: [], legalPages: [] };
  }
}
