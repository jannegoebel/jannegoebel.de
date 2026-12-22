import type { Db, IndexDescription } from "mongodb";

/**
 * The indexes better-auth's MongoDB adapter builds, with the same names and options. The adapter
 * starts them in the background and does not wait; building them here as well makes the start
 * wait for them, so the unique ones hold from the first request and closing never cuts a build
 * short. A test notices when better-auth wants different ones.
 */
export const AUTH_INDEXES: Record<string, IndexDescription[]> = {
  user: [
    { key: { email: 1 }, name: "user_email_uidx", unique: true },
    { key: { singleton: 1 }, name: "user_singleton_uidx", unique: true },
    {
      key: { username: 1 },
      name: "user_username_uidx",
      unique: true,
      partialFilterExpression: { username: { $gte: "" } },
    },
  ],
  session: [
    { key: { userId: 1 }, name: "session_userId_idx" },
    { key: { token: 1 }, name: "session_token_uidx", unique: true },
  ],
  account: [{ key: { userId: 1 }, name: "account_userId_idx" }],
  verification: [{ key: { identifier: 1 }, name: "verification_identifier_idx" }],
  twoFactor: [
    { key: { secret: 1 }, name: "twoFactor_secret_idx" },
    { key: { userId: 1 }, name: "twoFactor_userId_idx" },
  ],
};

export async function createAuthIndexes(database: Db) {
  await Promise.all(
    Object.entries(AUTH_INDEXES).map(([collection, indexes]) =>
      database.collection(collection).createIndexes(indexes),
    ),
  );
}
