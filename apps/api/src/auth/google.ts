import type { Environment } from "../config/environment.ts";

export type GoogleEnvironment = Pick<Environment, "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET">;

/** Google's settings for better-auth, or null when the environment has no client for it. */
export function googleProvider({ GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET }: GoogleEnvironment) {
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return null;
  return {
    clientId: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    // Google only signs in the account linked before; it never creates a User (ADR 0001).
    disableSignUp: true,
    disableImplicitSignUp: true,
    prompt: "select_account" as const,
    includeGrantedScopes: false,
  };
}

/** What better-auth would keep of Google's tokens; nothing is asked of Google after signing in. */
const TOKEN_FIELDS = [
  "accessToken",
  "refreshToken",
  "idToken",
  "accessTokenExpiresAt",
  "refreshTokenExpiresAt",
] as const;

/** The account with its tokens emptied; better-auth merges the result, so they are set to null. */
export function withoutTokens<Account extends Record<string, unknown>>(account: Account): Account {
  return { ...account, ...Object.fromEntries(TOKEN_FIELDS.map((field) => [field, null])) };
}
