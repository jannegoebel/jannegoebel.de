import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import t from "tap";
import { createThrottle } from "../../src/infrastructure/throttle.ts";
import { TEST_REDIS_URL } from "../helpers/environment.ts";

function setUp(test: { teardown: (fn: () => unknown) => void }) {
  const redis = new Redis(TEST_REDIS_URL, { keyPrefix: `test:${randomUUID()}:` });
  test.teardown(async () => {
    await redis.del("key");
    await redis.quit();
  });
  return redis;
}

t.test("spaces calls out, also between instances", async (t) => {
  const redis = setUp(t);
  const options = { key: "key", intervalMs: 100, maxWaitMs: 1_000 };
  const instances = [createThrottle(redis, options), createThrottle(redis, options)];

  const started = Date.now();
  const times = await Promise.all(
    [0, 1, 0, 1].map(async (index) => {
      t.equal(await instances[index]!.wait(), true);
      return Date.now() - started;
    }),
  );
  times.sort((a, b) => a - b);
  for (let index = 1; index < times.length; index += 1) {
    t.ok(times[index]! - times[index - 1]! >= 80, `call ${index} waited its turn: ${times}`);
  }
});

t.test("refuses at once when the wait would be too long", async (t) => {
  const throttle = createThrottle(setUp(t), { key: "key", intervalMs: 300, maxWaitMs: 350 });
  const first = throttle.wait();
  const second = throttle.wait();
  const started = Date.now();
  t.equal(await throttle.wait(), false);
  t.ok(Date.now() - started < 200, "without waiting");
  t.same(await Promise.all([first, second]), [true, true]);

  t.equal(await throttle.wait(), true, "a refused call takes no slot");
});

t.test("forgets its key once nobody waits", async (t) => {
  const redis = setUp(t);
  await createThrottle(redis, { key: "key", intervalMs: 50, maxWaitMs: 0 }).wait();
  t.ok((await redis.pttl("key")) <= 50);
  await new Promise((resolve) => setTimeout(resolve, 80));
  t.equal(await redis.exists("key"), 0);
});
