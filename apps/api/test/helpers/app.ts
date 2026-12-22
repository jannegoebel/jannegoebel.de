import type { FastifyBaseLogger } from "fastify";
import { Redis } from "ioredis";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { randomUUID } from "node:crypto";
import { pino } from "pino";
import t from "tap";
import { createApplication } from "../../src/app.ts";
import type { ObjectStore } from "../../src/storage/object-store.ts";
import type { SmtpEnvironment } from "../../src/config/environment.ts";
import { TEST_REDIS_URL, testEnvironment } from "./environment.ts";

type Teardown = { teardown: (fn: () => unknown) => void };

let shared: Promise<{ replicaSet: MongoMemoryReplSet; mongoClient: MongoClient }> | undefined;

/** One in-memory replica set and client per test file, stopped when the file ends. */
export function sharedMongo() {
  shared ??= (async () => {
    const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    const mongoClient = await new MongoClient(replicaSet.getUri()).connect();
    t.teardown(async () => {
      await mongoClient.close();
      await replicaSet.stop();
    });
    return { replicaSet, mongoClient };
  })();
  return shared;
}

export type TestAppOptions = {
  environment?: Partial<SmtpEnvironment>;
  logger?: FastifyBaseLogger;
  /** Object storage, e.g. `fakeObjectStore().store`; without one, storage is not set up. */
  objectStore?: ObjectStore;
};

/**
 * The real application with its own database and Redis key prefix, so tests never see each
 * other's data. Everything is removed when the test ends.
 */
export async function buildTestApp(test: Teardown, options: TestAppOptions = {}) {
  const { replicaSet, mongoClient } = await sharedMongo();
  const database = `test-${randomUUID()}`;
  const keyPrefix = `test:${randomUUID()}:`;
  const redis = new Redis(TEST_REDIS_URL, { keyPrefix, lazyConnect: true });

  const app = await createApplication({
    environment: testEnvironment({
      MONGO_URL: replicaSet.getUri(),
      MONGO_DATABASE: database,
      REDIS_URL: TEST_REDIS_URL,
      ...options.environment,
    }),
    logger: options.logger ?? pino({ level: "silent" }),
    mongoClient,
    redis,
    // Under the key prefix, so the jobs are removed with everything else.
    jobPrefix: `${keyPrefix}jobs`,
    objectStore: options.objectStore ?? null,
  });

  test.teardown(async () => {
    await app.close();
    await mongoClient.db(database).dropDatabase();
    await deleteKeys(redis, keyPrefix);
    await redis.quit();
  });

  return app;
}

/** SCAN patterns ignore ioredis' keyPrefix, so the keys are deleted by a client without one. */
async function deleteKeys(redis: Redis, keyPrefix: string) {
  const raw = redis.duplicate({ keyPrefix: "" });
  try {
    for await (const keys of raw.scanStream({ match: `${keyPrefix}*`, count: 500 })) {
      if (keys.length > 0) await raw.unlink(...keys);
    }
  } finally {
    await raw.quit();
  }
}
