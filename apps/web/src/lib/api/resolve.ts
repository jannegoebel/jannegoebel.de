/** What a path of the modules and collections shows, through the cache, or with drafts in draft mode. */
import { withViews } from "../modules.ts";
import { pagePath, resolveKey } from "../pages.ts";
import { apiCache, dataOf, PublicApiError, type PublicResolved, resolvePath } from "./client.ts";
import { type ModulePage, withContent } from "./modules.ts";

/**
 * The API's answers, a module with its content. Besides them `unavailable` when it is down and nothing older stands in (503),
 * `refused` when it rejected the path (404, with the navigation asked for on its own).
 */
export type Resolved =
  | Exclude<PublicResolved, { kind: "module" }>
  | ModulePage
  | { kind: "unavailable" }
  | { kind: "refused" };

/**
 * Asks the API what `url` is: a page, a redirect or nothing. With a preview token it shows the
 * drafts, never through the cache: they belong to one browser and change with every save. An
 * expired token falls back to the published state and says so (`previewEnded`), so the page can
 * drop the cookie.
 */
export async function resolveUrl(
  url: URL,
  token: string | null = null,
): Promise<{ resolved: Resolved; previewEnded: boolean }> {
  const path = pagePath(url.pathname);
  const filter = url.searchParams.get("filter") || null;
  const query = { path, ...(filter && { filter }) };
  try {
    if (token) {
      const resolved = await dataOf(
        resolvePath({ query, headers: { "x-preview-token": token }, throwOnError: true }),
      );
      return { resolved: await withContent(withViews(resolved)), previewEnded: false };
    }
    const resolved = await apiCache.get(resolveKey(path, filter), () =>
      dataOf(resolvePath({ query, throwOnError: true })),
    );
    return { resolved: await withContent(withViews(resolved)), previewEnded: false };
  } catch (error) {
    if (token && error instanceof PublicApiError && error.code === "preview_token_invalid") {
      return { resolved: (await resolveUrl(url)).resolved, previewEnded: true };
    }
    const status = error instanceof PublicApiError ? error.status : undefined;
    console.error("resolve_failed", path, error instanceof Error ? error.message : error);
    if (status !== undefined && status < 500 && status !== 429) {
      return { resolved: { kind: "refused" }, previewEnded: false };
    }
    return { resolved: { kind: "unavailable" }, previewEnded: false };
  }
}
