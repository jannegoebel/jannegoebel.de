import type { Application } from "../../src/app.ts";
import { API_KEY_HEADER } from "../../src/modules/api-keys/plugin.ts";

/** A key for `consumer` routes, as the website sends it. */
export async function consumerHeaders(app: Application, name = "website") {
  const { key } = await app.apiKeys.create({ name });
  return { [API_KEY_HEADER]: key };
}
