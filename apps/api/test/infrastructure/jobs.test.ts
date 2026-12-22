import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { UnrecoverableError } from "bullmq";
import Fastify from "fastify";
import { Redis } from "ioredis";
import t from "tap";
import { defineQueue, jobsPlugin } from "../../src/infrastructure/jobs.ts";
import { redisPlugin } from "../../src/infrastructure/redis.ts";
import { TEST_REDIS_URL } from "../helpers/environment.ts";
import { eventually } from "../helpers/eventually.ts";
import { captureLogs } from "../helpers/log-capture.ts";

type Teardown = { teardown: (fn: () => unknown) => void };
type Greeting = { name: string };

const greetings = defineQueue<Greeting>({
  name: "greetings",
  attempts: 3,
  retryDelayMs: 10,
  concurrency: 1,
});

/** Processes sharing one set of queues, as the API and the worker do. */
function setUp(test: Teardown) {
  const prefix = `test:${randomUUID()}`;
  const { lines, logger } = captureLogs();
  const redis = new Redis(TEST_REDIS_URL);
  const keys = () => redis.keys(`${prefix}:*`);

  test.teardown(async () => {
    const left = await keys();
    if (left.length > 0) await redis.unlink(...left);
    await redis.quit();
  });

  async function startProcess() {
    const app = Fastify({ loggerInstance: logger });
    await app.register(redisPlugin, { url: TEST_REDIS_URL, connect: true });
    await app.register(jobsPlugin, { prefix, connect: true });
    const connections: Redis[] = [];
    const duplicate = app.redis.duplicate.bind(app.redis);
    app.redis.duplicate = (...args) => {
      const connection = duplicate(...args);
      connections.push(connection);
      return connection;
    };
    test.teardown(() => app.close());
    return { app, connections };
  }

  /** The keys of single jobs, not those of the queue itself. */
  const storedJobs = async () => {
    const hashes = (await keys()).filter((key) => /:greetings:(\d+|id-.+)$/.test(key));
    return hashes.length;
  };

  return { lines, startProcess, storedJobs };
}

t.test("runs what another process queued, once the worker is ready", async (t) => {
  const { startProcess, storedJobs } = setUp(t);
  const api = await startProcess();
  const worker = await startProcess();
  const greeted: string[] = [];

  worker.app.jobs.worker(greetings, async ({ name }) => void greeted.push(name));
  await api.app.jobs.producer(greetings).add({ name: "Ada" });
  await sleep(100);
  t.same(greeted, [], "nothing runs before the app is ready");

  await worker.app.ready();
  await eventually(() => greeted.length === 1);
  t.same(greeted, ["Ada"]);
  await eventually(async () => (await storedJobs()) === 0);
});

t.test("ignores a second job with the same id while the first waits", async (t) => {
  const { startProcess } = setUp(t);
  const { app } = await startProcess();
  const greeted: string[] = [];
  const producer = app.jobs.producer(greetings);

  await producer.add({ name: "first" }, { id: "id-1" });
  await producer.add({ name: "second" }, { id: "id-1" });
  await producer.add({ name: "other" }, { id: "id-2" });
  app.jobs.worker(greetings, async ({ name }) => void greeted.push(name));
  await app.ready();

  await eventually(() => greeted.length === 2);
  t.same(greeted, ["first", "other"]);
});

t.test("a job outlives the worker: another one finishes it", async (t) => {
  const { lines, startProcess } = setUp(t);
  const slowRetry = { ...greetings, retryDelayMs: 300 };
  const first = await startProcess();
  await first.app.jobs.producer(slowRetry).add({ name: "Ada" });

  first.app.jobs.worker(slowRetry, async () => {
    throw new Error("shutting down");
  });
  await first.app.ready();
  await eventually(() => lines.some((line) => line.msg === "job_retrying"));
  await first.app.close();

  const second = await startProcess();
  const greeted: string[] = [];
  second.app.jobs.worker(slowRetry, async ({ name }) => void greeted.push(name));
  await second.app.ready();
  await eventually(() => greeted.length === 1);
  t.same(greeted, ["Ada"]);
});

t.test("closing waits for a running job", async (t) => {
  const { startProcess } = setUp(t);
  const { app } = await startProcess();
  let started = false;
  let finished = false;
  app.jobs.worker(greetings, async () => {
    started = true;
    await sleep(200);
    finished = true;
  });
  await app.jobs.producer(greetings).add({ name: "Ada" });
  await app.ready();

  await eventually(() => started);
  await app.close();
  t.ok(finished);
});

t.test("retries, then logs the failure and keeps nothing of the job", async (t) => {
  const { lines, startProcess, storedJobs } = setUp(t);
  const { app } = await startProcess();
  const finals: boolean[] = [];
  app.jobs.worker(greetings, async (_data, { final }) => {
    finals.push(final);
    throw new Error("nobody home");
  });
  await app.jobs.producer(greetings).add({ name: "Ada" });
  await app.ready();

  await eventually(() => lines.some((line) => line.msg === "job_failed"));
  t.same(finals, [false, false, true], "each run knows whether it is the last");
  const logged = lines.filter((line) => line.queue === "greetings");
  t.match(logged, [
    { level: 40, msg: "job_retrying", attemptsMade: 1, attempts: 3 },
    { level: 40, msg: "job_retrying", attemptsMade: 2, attempts: 3 },
    { level: 50, msg: "job_failed", attemptsMade: 3, err: { message: "nobody home" } },
  ]);
  t.notMatch(JSON.stringify(logged), "Ada", "what a job carries is never logged");
  await eventually(async () => (await storedJobs()) === 0);
});

t.test("does not retry what can never work", async (t) => {
  const { lines, startProcess } = setUp(t);
  const { app } = await startProcess();
  let runs = 0;
  app.jobs.worker(greetings, async () => {
    runs += 1;
    throw new UnrecoverableError("no such template");
  });
  await app.jobs.producer(greetings).add({ name: "Ada" });
  await app.ready();

  await eventually(() => lines.some((line) => line.msg === "job_failed"));
  t.equal(runs, 1);
});

t.test("closes its connections, also while Redis is down", async (t) => {
  for (const outage of [false, true]) {
    const { startProcess } = setUp(t);
    const { app, connections } = await startProcess();
    app.jobs.worker(greetings, async () => {});
    await app.jobs.producer(greetings).add({ name: "Ada" });
    await app.ready();
    t.equal(connections.length, 2);

    if (outage) {
      for (const connection of connections) connection.disconnect();
      await eventually(() => connections.every(({ status }) => status === "end"));
    }
    await app.close();
    await eventually(() => connections.every(({ status }) => status === "end"));
  }
});

t.test("queueing fails at once while Redis is down", { timeout: 5_000 }, async (t) => {
  const { startProcess } = setUp(t);
  const { app, connections } = await startProcess();
  const producer = app.jobs.producer(greetings);
  await producer.add({ name: "Ada" });

  for (const connection of connections) connection.disconnect();
  await eventually(() => connections.every(({ status }) => status === "end"));
  await t.rejects(producer.add({ name: "Grace" }));
});

t.test("logs connection errors of both sides, but leaves an outage to the app", async (t) => {
  const { lines, startProcess } = setUp(t);
  const { app, connections } = await startProcess();
  app.jobs.worker(greetings, async () => {});
  await app.jobs.producer(greetings).add({ name: "Ada" });
  await app.ready();

  const fail = () => {
    for (const connection of connections) connection.emit("error", new Error("connection lost"));
  };
  const logged = () => lines.map((line) => line.msg).toSorted();
  fail();
  t.same(logged(), ["job_queue_error", "job_worker_error"]);

  app.redis.disconnect();
  await eventually(() => app.redis.status === "end");
  fail();
  t.equal(logged().length, 2, "nothing more while Redis is down");
});

t.test("without infrastructure nothing can be queued or run", async (t) => {
  const app = Fastify();
  await app.register(redisPlugin, { url: "redis://127.0.0.1:1", connect: false });
  await app.register(jobsPlugin, { connect: false });
  t.teardown(() => app.close());

  await t.rejects(app.jobs.producer(greetings).add({ name: "Ada" }), /without infrastructure/);
  t.throws(() => app.jobs.worker(greetings, async () => {}), /without infrastructure/);
  await t.rejects(
    app.jobs.producer(greetings).schedule("daily", "0 8 * * *", { name: "Ada" }),
    /without infrastructure/,
  );
});
