import type { FastifyRequest } from "fastify";
import { isIPv4 } from "node:net";
import { CoreError } from "../errors/core-errors.ts";
import type { RateLimiter, RateLimitRule } from "../infrastructure/rate-limit.ts";
import { shortenAddress } from "../modules/audit/client.ts";

/**
 * Whom a limit counts: an IPv4 address, or the /48 network of an IPv6 address. One IPv6
 * connection usually has a whole network of addresses to pick from.
 */
export function limitKeyOf(ip: string): string {
  return isIPv4(ip) ? ip : (shortenAddress(ip) ?? ip);
}

/**
 * An `onRequest` hook that counts requests per client under `name` and answers `rate_limited`,
 * with `Retry-After`, once there are too many. Routes with the same name share one count.
 */
export function rateLimit(limiter: RateLimiter, name: string, rule: RateLimitRule) {
  return async (request: FastifyRequest) => {
    const decision = await limiter.consume(`${limitKeyOf(request.ip)}|${name}`, rule);
    if (decision.allowed) return;
    throw CoreError("rate_limited", { headers: { "retry-after": String(decision.retryAfter) } });
  };
}
