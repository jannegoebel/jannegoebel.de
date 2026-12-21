import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { pino } from "pino";
import t from "tap";
import { createWorkerApplication } from "../src/worker-app.ts";
import { TEST_REDIS_URL, testEnvironment } from "./helpers/environment.ts";
import { eventually } from "./helpers/eventually.ts";

const logger = pino({ level: "silent" });
const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
t.teardown(() => replicaSet.stop());

t.test("is healthy while its services are up, and 503 once Redis is gone", async (t) => {
  const redis = new Redis(TEST_REDIS_URL, { lazyConnect: true, retryStrategy: () => null });
  const app = await createWorkerApplication({
    environment: testEnvironment({ MONGO_URL: replicaSet.getUri() }),
    logger,
    redis,
    jobPrefix: `test:${randomUUID()}`,
  });
  t.teardown(() => app.close());

  const healthy = await app.inject({ url: "/health" });
  t.equal(healthy.statusCode, 200);
  t.same(healthy.json().data, { mongodb: "up", redis: "up" });

  redis.disconnect();
  await eventually(() => redis.status === "end");
  const down = await app.inject({ url: "/health" });
  t.equal(down.statusCode, 503);
  t.same(down.json(), { ok: false, message: "service_unavailable", data: null });
});

t.test("serves nothing but its health", async (t) => {
  const mongoClient = new MongoClient(replicaSet.getUri());
  t.teardown(() => mongoClient.close());
  const app = await createWorkerApplication({
    environment: testEnvironment({ REDIS_URL: TEST_REDIS_URL }),
    logger,
    mongoClient,
  });
  t.teardown(() => app.close());

  const response = await app.inject({ url: "/internal/v1/status" });
  t.equal(response.statusCode, 404);
  t.same(response.json(), { ok: false, message: "not_found", data: null });
});

t.test("closes what connected when a later service fails", async (t) => {
  const environment = testEnvironment({ MONGO_URL: replicaSet.getUri() });
  await t.rejects(createWorkerApplication({ environment }));
  // tap would time out here if the MongoDB client were left open.
});
