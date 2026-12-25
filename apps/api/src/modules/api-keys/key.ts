import { createHash, randomBytes } from "node:crypto";

/** `jg_` and 32 random bytes in base64url. */
export const API_KEY_PATTERN = /^jg_[A-Za-z0-9_-]{43}$/;
const PREFIX_LENGTH = 11;

export type GeneratedKey = { key: string; hash: string; prefix: string };

/** Fast on purpose: keys are random, so there is nothing to guess that a slow hash would protect. */
export function hashApiKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function prefixOf(key: string): string {
  return key.slice(0, PREFIX_LENGTH);
}

export function generateApiKey(): GeneratedKey {
  const key = `jg_${randomBytes(32).toString("base64url")}`;
  return { key, hash: hashApiKey(key), prefix: prefixOf(key) };
}

/** Whether a header can be a key at all, before the database is asked. */
export function looksLikeApiKey(value: unknown): value is string {
  return typeof value === "string" && API_KEY_PATTERN.test(value);
}
