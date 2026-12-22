import type { RateLimiter } from "../infrastructure/rate-limit.ts";

/** At most one mail a minute to the same person… */
const SPACING = { window: 60, max: 1 };
/** …and ten an hour, whatever the IPs asking for them. */
const HOURLY = { window: 60 * 60, max: 10 };

/**
 * Limits the mails one person can be sent: magic links, resets, verifications and codes together. The
 * limits per IP do not stop requests from many addresses, and they could flood the inbox.
 */
export function createRecipientLimit(limiter: RateLimiter) {
  return {
    /** Counts a link to the User and says whether it may go out. */
    allow: async (userId: string) =>
      (await limiter.consume(`${userId}:spacing`, SPACING)).allowed &&
      (await limiter.consume(`${userId}:hourly`, HOURLY)).allowed,
    /** Sign-in codes may follow each other sooner, but count towards the hour. */
    allowCode: async (userId: string) =>
      (await limiter.consume(`${userId}:hourly`, HOURLY)).allowed,
  };
}

export type RecipientLimit = ReturnType<typeof createRecipientLimit>;
