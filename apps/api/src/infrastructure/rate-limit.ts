import type { Redis } from "ioredis";

export type RateLimitRule = {
  /** Seconds. */
  window: number;
  max: number;
};

export type RateLimitDecision =
  | { allowed: true; retryAfter: null }
  | { allowed: false; /** Seconds until the window ends. */ retryAfter: number };

// Counts and checks in one step inside Redis, so concurrent requests cannot all pass a stale count.
const CONSUME = `
local count = redis.call("INCR", KEYS[1])
if count == 1 or redis.call("TTL", KEYS[1]) < 0 then
  redis.call("EXPIRE", KEYS[1], ARGV[1])
end
local ttl = redis.call("TTL", KEYS[1])
if count > tonumber(ARGV[2]) then
  return {0, ttl}
end
return {1, ttl}
`;

/**
 * A fixed-window rate limiter in Redis, shared by every API instance. `consume` counts one request
 * against `key` and says whether it may pass. Serves as better-auth's storage, too.
 */
export function createRateLimiter(redis: Redis, prefix: string) {
  return {
    consume: async (key: string, rule: RateLimitRule): Promise<RateLimitDecision> => {
      const [allowed, ttl] = (await redis.eval(
        CONSUME,
        1,
        `${prefix}:${key}`,
        rule.window,
        rule.max,
      )) as [number, number];
      return allowed === 1
        ? { allowed: true, retryAfter: null }
        : { allowed: false, retryAfter: Math.max(ttl, 1) };
    },
  };
}

export type RateLimiter = ReturnType<typeof createRateLimiter>;
