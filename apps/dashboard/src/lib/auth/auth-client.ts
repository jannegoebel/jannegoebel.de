import { createAuthClient } from "better-auth/client";
import { magicLinkClient, twoFactorClient, usernameClient } from "better-auth/client/plugins";
import { config } from "@/config.ts";

/** better-auth's routes on the API; everything else goes through the generated client. */
export const AUTH_PATH = "/internal/v1/auth";

/**
 * better-auth's own client, for signing in and out, links, codes and passwords. Its session is not
 * used: who is signed in comes from `/me`, through TanStack Query.
 */
export const authClient = createAuthClient({
  baseURL: config.apiUrl,
  basePath: AUTH_PATH,
  fetchOptions: { credentials: "include" },
  plugins: [usernameClient(), magicLinkClient(), twoFactorClient()],
});
