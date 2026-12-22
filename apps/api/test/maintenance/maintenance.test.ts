import { Redis } from "ioredis";
import t from "tap";
import { createWorkerApplication } from "../../src/worker-app.ts";
import { TEST_REDIS_URL } from "../helpers/environment.ts";
import { eventually } from "../helpers/eventually.ts";
import { settled, startStack } from "../helpers/stack.ts";
import { fakeObjectStore } from "../helpers/storage.ts";
import { insertReady, STORAGE_ENVIRONMENT, storedUpload } from "../helpers/uploads.ts";

type Teardown = Parameters<typeof startStack>[0];

const setUp = (test: Teardown, storage = fakeObjectStore()) =>
  startStack(test, { environment: STORAGE_ENVIRONMENT, objectStore: storage.store });

t.test("a worker that never ran the daily tasks catches up at its start", async (t) => {
  const stack = await setUp(t);
  await eventually(() => stack.logged("uploads_cleaned_up").length === 1);
  t.match(stack.logged("uploads_cleaned_up"), [{ deleted: 0 }]);

  const raw = new Redis(TEST_REDIS_URL, { keyPrefix: stack.keyPrefix });
  t.teardown(() => raw.quit());
  await eventually(async () => (await raw.get("maintenance:last-run:graph-secret")) !== null);
  const lastRun = Number(await raw.get("maintenance:last-run:uploads-cleanup"));
  t.ok(Date.now() - lastRun < 60_000, "remembers when it ran");
});

t.test("a worker that ran them recently does not", async (t) => {
  const first = await setUp(t);
  await eventually(() => first.logged("uploads_cleaned_up").length === 1);
  await settled(first.jobPrefix, "maintenance");

  // A second worker on the same Redis, as after a restart.
  const redis = new Redis(TEST_REDIS_URL, { keyPrefix: first.keyPrefix, lazyConnect: true });
  const restarted = await createWorkerApplication({
    environment: first.environment,
    logger: first.worker!.log,
    mongoClient: first.mongoClient,
    redis,
    jobPrefix: first.jobPrefix,
    objectStore: fakeObjectStore().store,
  });
  t.teardown(async () => {
    await restarted.close();
    redis.disconnect();
  });
  await restarted.ready();
  await settled(first.jobPrefix, "maintenance");
  t.equal(first.logged("uploads_cleaned_up").length, 1, "no second run");
});

t.test("the nightly task deletes what is due", async (t) => {
  const storage = fakeObjectStore();
  const stack = await setUp(t, storage);
  await eventually(() => stack.logged("uploads_cleaned_up").length === 1);
  const { id } = await insertReady(stack.api, storage, {
    updatedAt: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000),
  });

  await stack.producers.maintenance.add({ task: "uploads-cleanup" });
  await eventually(() => stack.logged("uploads_cleaned_up").length === 2);
  t.match(stack.logged("uploads_cleaned_up").at(-1), { deleted: 1 });
  t.equal(await storedUpload(stack.api, id), null);
});

t.test("an unknown task is logged and dropped", async (t) => {
  const stack = await setUp(t);
  await stack.producers.maintenance.add({ task: "nothing-like-this" as never });
  await eventually(() => stack.logged("maintenance_task_unknown").length === 1);
  t.match(stack.logged("maintenance_task_unknown"), [{ level: 40, task: "nothing-like-this" }]);
});
