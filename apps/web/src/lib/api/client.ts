/** The API for pages, configured for this environment. Server only; never import it in a script. */
import { API_KEY, API_URL } from "astro:env/server";
import { configurePublicApi } from "./public-api.ts";

configurePublicApi(API_URL, API_KEY);

export { dataOf, PublicApiError } from "./public-api.ts";
export * from "./public/sdk.gen.ts";
export type * from "./public/types.gen.ts";
