import { once } from "node:events";
import Fastify from "fastify";
import { Redis } from "ioredis";
import t from "tap";
import { redisPlugin } from "../../src/infrastructure/redis.ts";
import { TEST_REDIS_URL } from "../helpers/environment.ts";
import { captureLogs } from "../helpers/log-capture.ts";

t.test("connects and quits the client it owns", async (t) => {
  const app = Fastify();
  await app.register(redisPlugin, { url: TEST_REDIS_URL, connect: true });

  t.equal(await app.redis.ping(), "PONG");
  const ended = once(app.redis, "end");
  await app.close();
  await ended;
  t.pass("the connection ended");
});

t.test("leaves an injected client open", async (t) => {
  const client = new Redis(TEST_REDIS_URL);
  t.teardown(() => client.quit());

  const app = Fastify();
  await app.register(redisPlugin, { url: "unused", client, connect: true });
  await app.close();

  t.equal(await client.ping(), "PONG");
});

t.test("fails the start when Redis is unreachable", async (t) => {
  const app = Fastify();
  await t.rejects(async () => {
    await app.register(redisPlugin, { url: "redis://127.0.0.1:1", connect: true });
  });

  const client = new Redis("redis://127.0.0.1:1", { lazyConnect: true, retryStrategy: () => null });
  await t.rejects(async () => {
    await Fastify().register(redisPlugin, { url: "unused", client, connect: true });
  });
  t.equal(client.status, "end", "an injected client is left to its owner");
});

t.test("does not connect when connect is false, and disconnects on close", async (t) => {
  const app = Fastify();
  await app.register(redisPlugin, { url: "redis://127.0.0.1:1", connect: false });
  t.equal(app.redis.status, "wait");
  await app.close();
  t.equal(app.redis.status, "end");
});

t.test("logs each outage once", async (t) => {
  const { lines, logger } = captureLogs();
  const app = Fastify({ loggerInstance: logger });
  await app.register(redisPlugin, { url: TEST_REDIS_URL, connect: true });
  t.teardown(() => app.close());

  app.redis.emit("error", new Error("connection lost"));
  app.redis.emit("error", new Error("connection lost"));
  app.redis.emit("ready");
  app.redis.emit("ready");

  t.same(
    lines.map((line) => line.msg),
    ["redis_unavailable", "redis_available"],
  );
  t.equal(lines[0]?.err.message, "connection lost");
});
