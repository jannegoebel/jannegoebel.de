/** What a path of the collections shows, through the cache. Server only. */
import { pagePath, resolveKey } from "../pages.ts";
import { apiCache, dataOf, PublicApiError, type PublicResolved, resolvePath } from "./client.ts";

/**
 * Besides the API's answers: `unavailable` when it is down and nothing older stands in (503),
 * `refused` when it rejected the path (404, with the navigation asked for on its own).
 */
export type Resolved = PublicResolved | { kind: "unavailable" } | { kind: "refused" };

/**
 * Asks the API what `url` is: a page, a redirect or nothing.
 */
export async function resolveUrl(url: URL): Promise<Resolved> {
  const path = pagePath(url.pathname);
  const filter = url.searchParams.get("filter") || null;
  try {
    return await apiCache.get(resolveKey(path, filter), () =>
      dataOf(resolvePath({ query: { path, ...(filter && { filter }) }, throwOnError: true })),
    );
  } catch (error) {
    const status = error instanceof PublicApiError ? error.status : undefined;
    console.error("resolve_failed", path, error instanceof Error ? error.message : error);
    if (status !== undefined && status < 500 && status !== 429) {
      return { kind: "refused" };
    }
    return { kind: "unavailable" };
  }
}
