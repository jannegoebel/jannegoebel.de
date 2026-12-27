import { setTimeout as sleep } from "node:timers/promises";
import type { Redis } from "ioredis";

// Reserves the next free slot in one step inside Redis, so instances never get the same one.
const RESERVE_SCRIPT = `
local time = redis.call("TIME")
local now = time[1] * 1000 + math.floor(time[2] / 1000)
local last = tonumber(redis.call("GET", KEYS[1]) or "0")
local slot = math.max(now, last + tonumber(ARGV[1]))
if slot - now > tonumber(ARGV[2]) then
  return -1
end
redis.call("SET", KEYS[1], slot, "PX", slot - now + tonumber(ARGV[1]))
return slot - now
`;

/**
 * Spaces out calls to a service that asks for it, across every API instance: one per
 * `intervalMs`. `wait` resolves when it is the caller's turn, or at once with false when that
 * would take longer than `maxWaitMs`.
 */
export function createThrottle(
  redis: Redis,
  { key, intervalMs, maxWaitMs }: { key: string; intervalMs: number; maxWaitMs: number },
) {
  return {
    wait: async (): Promise<boolean> => {
      const delay = Number(await redis.eval(RESERVE_SCRIPT, 1, key, intervalMs, maxWaitMs));
      if (delay < 0) return false;
      if (delay > 0) await sleep(delay);
      return true;
    },
  };
}

export type Throttle = ReturnType<typeof createThrottle>;
