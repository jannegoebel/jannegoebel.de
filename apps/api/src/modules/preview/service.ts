import type { Redis } from "ioredis";
import { createHash, randomBytes } from "node:crypto";
import { PreviewError } from "./errors.ts";
import type { PreviewToken, PreviewTokenInput } from "./schemas.ts";

/** How long a token shows drafts; the website's cookie lasts as long. */
export const PREVIEW_TOKEN_TTL_SECONDS = 60 * 60;

/** 32 random bytes in base64url. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

const keyOf = (token: string) =>
  `preview-token:${createHash("sha256").update(token).digest("hex")}`;

export type PreviewDependencies = { redis: Redis; websiteUrl: string };

/**
 * Tokens for the website's draft mode. Redis keeps only their hash, with the time they expire, and
 * forgets them on its own after an hour. One token shows every draft, so the website can move
 * from a subpage to its overview.
 */
export function createPreviewService({ redis, websiteUrl }: PreviewDependencies) {
  return {
    async create({ path = "/" }: PreviewTokenInput): Promise<PreviewToken> {
      const token = randomBytes(32).toString("base64url");
      const expiresAt = new Date(Date.now() + PREVIEW_TOKEN_TTL_SECONDS * 1000);
      await redis.set(keyOf(token), expiresAt.toISOString(), "EX", PREVIEW_TOKEN_TTL_SECONDS);
      const url = new URL("/preview", websiteUrl);
      url.searchParams.set("token", token);
      url.searchParams.set("path", path);
      return { url: url.toString(), expiresAt: expiresAt.toISOString() };
    },

    /** When a token sent along ends; without one, null. */
    async verify(token: string | undefined): Promise<{ expiresAt: Date } | null> {
      if (token === undefined) return null;
      const expiresAt = TOKEN_PATTERN.test(token) ? await redis.get(keyOf(token)) : null;
      if (!expiresAt) throw PreviewError("preview_token_invalid");
      return { expiresAt: new Date(expiresAt) };
    },
  };
}

export type PreviewService = ReturnType<typeof createPreviewService>;
