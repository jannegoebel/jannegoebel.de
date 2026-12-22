import { randomUUID } from "node:crypto";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { ALERTS_QUEUE } from "../../src/alerts/queue.ts";
import { createApplication } from "../../src/app.ts";
import type { Environment } from "../../src/config/environment.ts";
import { loggerOptions } from "../../src/logging/logger.ts";
import { MAINTENANCE_QUEUE } from "../../src/maintenance/worker.ts";
import { IMAGES_QUEUE } from "../../src/modules/uploads/plugin.ts";
import type { ImageLimits } from "../../src/modules/uploads/variants.ts";
import type { ObjectStore } from "../../src/storage/object-store.ts";
import { createWorkerApplication } from "../../src/worker-app.ts";
import { sharedMongo } from "./app.ts";
import { createUser } from "./auth.ts";
import { TEST_REDIS_URL, testEnvironment } from "./environment.ts";
import { eventually } from "./eventually.ts";
import { captureLogs } from "./log-capture.ts";
import { fakeMailTransport } from "./mail.ts";

type Teardown = { teardown: (fn: () => unknown) => void };

export type StackOptions = {
  environment?: Partial<Environment>;
  /** The User as setup creates them; `false` for a fresh install. */
  user?: boolean;
  /** Without the real worker, a test's own workers have the queues to themselves. */
  worker?: boolean;
  /** Shared by API and worker, e.g. `fakeObjectStore().store`; without one, there is none. */
  objectStore?: ObjectStore;
  imageLimits?: ImageLimits;
};

/**
 * API and worker as in production, with their own database and Redis prefix. Mails end in a
 * transport that records them, rendered as they would be sent.
 */
export async function startStack(test: Teardown, options: StackOptions = {}) {
  const { replicaSet, mongoClient } = await sharedMongo();
  const mail = fakeMailTransport();
  const { lines, logger } = captureLogs(
    loggerOptions({ NODE_ENV: "production", LOG_LEVEL: "info" }),
  );
  const keyPrefix = `test:${randomUUID()}:`;
  const environment = {
    ...testEnvironment({
      MONGO_URL: replicaSet.getUri(),
      MONGO_DATABASE: `test-${randomUUID()}`,
      REDIS_URL: TEST_REDIS_URL,
    }),
    ...options.environment,
  } as Environment;
  // The apps leave clients they were given open; the stack closes them.
  const clients: Redis[] = [];
  const redis = () => {
    const client = new Redis(TEST_REDIS_URL, { keyPrefix, lazyConnect: true });
    clients.push(client);
    return client;
  };
  const jobPrefix = `${keyPrefix}jobs`;
  const shared = {
    environment,
    logger,
    mongoClient,
    jobPrefix,
    objectStore: options.objectStore ?? null,
    imageLimits: options.imageLimits,
  };
  const api = await createApplication({ ...shared, redis: redis() });
  const worker =
    options.worker === false
      ? null
      : await createWorkerApplication({ ...shared, redis: redis(), mailTransport: mail.transport });
  test.teardown(async () => {
    await api.close();
    await worker?.close();
    for (const client of clients) client.disconnect();
    await mongoClient.db(environment.MONGO_DATABASE).dropDatabase();
    const raw = new Redis(TEST_REDIS_URL);
    const keys = await raw.keys(`${keyPrefix}*`);
    if (keys.length > 0) await raw.unlink(...keys);
    await raw.quit();
  });
  if (options.user !== false) await createUser(api);
  // Producers hook into closing, which is only possible before the start.
  const producers = {
    alerts: api.jobs.producer(ALERTS_QUEUE),
    maintenance: api.jobs.producer(MAINTENANCE_QUEUE),
    // Without the pause between attempts.
    images: api.jobs.producer({ ...IMAGES_QUEUE, retryDelayMs: 1 }),
  };
  await api.ready();
  await worker?.ready();

  const logged = (msg: string) => lines.filter((line) => line.msg === msg);
  return {
    api,
    worker,
    mail,
    lines,
    logged,
    producers,
    jobPrefix,
    keyPrefix,
    environment,
    replicaSet,
    mongoClient,
  };
}

export type Stack = Awaited<ReturnType<typeof startStack>>;

/** Waits until a queue has nothing left to do. */
export async function settled(jobPrefix: string, queue = "alerts") {
  const connection = new Redis(TEST_REDIS_URL);
  const jobs = new Queue(queue, { connection, prefix: jobPrefix });
  try {
    await eventually(async () => {
      // The maintenance queue always holds the next scheduled run, delayed until the morning.
      const states =
        queue === "maintenance" ? ["waiting", "active"] : ["waiting", "active", "delayed"];
      const counts = await jobs.getJobCounts(...(states as ["waiting"]));
      return Object.values(counts).every((count) => count === 0);
    });
  } finally {
    await jobs.close();
    await connection.quit();
  }
}
