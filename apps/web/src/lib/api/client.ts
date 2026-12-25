/** The API for pages, configured for this environment. Server only; never import it in a script. */
import { API_KEY, API_URL } from "astro:env/server";
import { createApiCache } from "./cache.ts";
import { configurePublicApi } from "./public-api.ts";

configurePublicApi(API_URL, API_KEY);

/** Published answers of the API, shared by every page; `POST /purge` empties it. */
export const apiCache = createApiCache({
  onStale: (key, error) => console.warn("api_stale_answer", key, error.code),
});

export { dataOf, PublicApiError } from "./public-api.ts";
export * from "./public/sdk.gen.ts";
export type * from "./public/types.gen.ts";
