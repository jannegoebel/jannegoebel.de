import { Redis } from "ioredis";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { pino } from "pino";
import t from "tap";
import { createApplication } from "../src/app.ts";
import { TEST_REDIS_URL, testEnvironment } from "./helpers/environment.ts";

const logger = pino({ level: "silent" });

t.test("builds without connecting when connectInfrastructure is false", async (t) => {
  const app = await createApplication({
    environment: testEnvironment(),
    logger,
    connectInfrastructure: false,
  });
  t.teardown(() => app.close());

  const response = await app.inject({
    url: "/nowhere",
    headers: { origin: "http://127.0.0.1:5110" },
  });
  t.equal(response.statusCode, 404);
  t.same(response.json(), { ok: false, message: "not_found", data: null });
  t.match(response.headers["x-request-id"], /^[0-9a-f-]{36}$/);
  t.equal(response.headers["access-control-allow-origin"], "http://127.0.0.1:5110");
  t.equal(app.redis.status, "wait");
});

t.test("connects to MongoDB and Redis", async (t) => {
  const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.teardown(() => replicaSet.stop());

  const app = await createApplication({
    environment: testEnvironment({ MONGO_URL: replicaSet.getUri(), REDIS_URL: TEST_REDIS_URL }),
    logger,
  });
  t.teardown(() => app.close());

  t.match(await app.mongo.database.command({ ping: 1 }), { ok: 1 });
  t.equal(await app.redis.ping(), "PONG");
});

t.test("uses injected clients", async (t) => {
  const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  const mongoClient = new MongoClient(replicaSet.getUri());
  const redis = new Redis(TEST_REDIS_URL, { lazyConnect: true });
  t.teardown(async () => {
    await mongoClient.close();
    await redis.quit();
    await replicaSet.stop();
  });

  const app = await createApplication({
    environment: testEnvironment(),
    logger,
    mongoClient,
    redis,
  });
  await app.close();

  t.equal(app.mongo.client, mongoClient);
  t.equal(redis.status, "ready", "the injected client stays open");
});

t.test("closes what connected when a later service fails", async (t) => {
  const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.teardown(() => replicaSet.stop());

  await t.rejects(
    createApplication({
      environment: testEnvironment({ MONGO_URL: replicaSet.getUri() }),
      logger,
    }),
  );
  // tap would time out here if the MongoDB client were left open.
});

t.test("trusts proxy headers only when configured", async (t) => {
  for (const trustProxy of [false, true]) {
    const app = await createApplication({
      environment: testEnvironment({ TRUST_PROXY: trustProxy }),
      logger,
      connectInfrastructure: false,
    });
    app.get("/ip", async (request) => ({ ip: request.ip }));
    t.teardown(() => app.close());

    const response = await app.inject({
      url: "/ip",
      headers: { "x-forwarded-for": "203.0.113.7" },
    });
    t.equal(
      response.json().ip,
      trustProxy ? "203.0.113.7" : "127.0.0.1",
      `TRUST_PROXY=${trustProxy}`,
    );
  }
});

t.test("limits JSON bodies to 1 MB", async (t) => {
  const app = await createApplication({
    environment: testEnvironment(),
    logger,
    connectInfrastructure: false,
  });
  app.post("/echo", async () => ({ ok: true }));
  t.teardown(() => app.close());

  const fits = await app.inject({
    method: "POST",
    url: "/echo",
    payload: { text: "x".repeat(1000) },
  });
  t.equal(fits.statusCode, 200);

  const tooLarge = await app.inject({
    method: "POST",
    url: "/echo",
    payload: { text: "x".repeat(1024 * 1024) },
  });
  t.equal(tooLarge.statusCode, 413);
  t.equal(tooLarge.json().message, "payload_too_large");
});

t.test("the public API answers without CORS headers", async (t) => {
  const app = await createApplication({
    environment: testEnvironment(),
    logger,
    connectInfrastructure: false,
  });
  t.teardown(() => app.close());

  const response = await app.inject({
    url: "/public/v1/nowhere",
    headers: { origin: "http://127.0.0.1:5110" },
  });
  t.equal(response.statusCode, 404);
  t.notOk(response.headers["access-control-allow-origin"]);
});
