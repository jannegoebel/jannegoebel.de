import fastifyPlugin from "fastify-plugin";
import { Redis } from "ioredis";

declare module "fastify" {
  interface FastifyInstance {
    redis: Redis;
  }
}

export type RedisOptions = {
  url: string;
  /** A client the caller owns and closes, e.g. in tests. */
  client?: Redis;
  connect: boolean;
};

/**
 * Connects to Redis and fails the start if it is unreachable. Later outages do not crash the
 * API: commands fail fast, ioredis reconnects, and each outage is logged once.
 */
export const redisPlugin = fastifyPlugin(
  async (app, { url, client, connect }: RedisOptions) => {
    const redis =
      client ??
      new Redis(url, {
        lazyConnect: true,
        maxRetriesPerRequest: 1,
        connectionName: "jannegoebel-api",
      });

    let available = true;
    redis.on("error", (err) => {
      if (!available) return;
      available = false;
      app.log.error({ err }, "redis_unavailable");
    });
    redis.on("ready", () => {
      if (available) return;
      available = true;
      app.log.info("redis_available");
    });

    if (connect && redis.status === "wait") {
      try {
        await redis.connect();
      } catch (error) {
        if (!client) redis.disconnect();
        throw error;
      }
    }

    if (!client) {
      app.addHook("onClose", async () => {
        if (redis.status === "ready") await redis.quit();
        else redis.disconnect();
      });
    }
    app.decorate("redis", redis);
  },
  { name: "redis" },
);
