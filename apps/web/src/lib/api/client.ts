/** The API for pages, configured for this environment. Server only; never import it in a script. */
import { API_URL } from "astro:env/server";
import { configurePublicApi } from "./public-api.ts";

configurePublicApi(API_URL);

export { dataOf, PublicApiError } from "./public-api.ts";
export * from "./public/sdk.gen.ts";
