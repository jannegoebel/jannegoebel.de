import type { FastifyInstance } from "fastify";
import type { ServiceState } from "./schemas.ts";

/** A check that takes longer counts as down, so the status stays fast during an outage. */
export const CHECK_TIMEOUT_MS = 1_000;

function withTimeout<T>(promise: Promise<T>, milliseconds: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("check_timed_out")), milliseconds);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

async function check(probe: () => Promise<unknown>): Promise<ServiceState> {
  try {
    await withTimeout(probe(), CHECK_TIMEOUT_MS);
    return "up";
  } catch {
    return "down";
  }
}

export async function checkServices(app: FastifyInstance) {
  const [mongodb, redis] = await Promise.all([
    check(() => app.mongo.database.command({ ping: 1 })),
    // While ioredis reconnects, commands would wait in its offline queue.
    check(async () => {
      if (app.redis.status !== "ready") throw new Error("redis_not_ready");
      await app.redis.ping();
    }),
  ]);
  return { mongodb, redis };
}
