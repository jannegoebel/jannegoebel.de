import assert from "node:assert/strict";
import { test } from "node:test";
import { createApiCache } from "../src/lib/api/cache.ts";
import { PublicApiError } from "../src/lib/api/public-api.ts";

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/** A cache on a clock the test moves, and an API that counts its calls. */
function setUp(options: Parameters<typeof createApiCache>[0] = {}) {
  let time = 0;
  const stale: string[] = [];
  const cache = createApiCache({
    now: () => time,
    onStale: (key, error) => stale.push(`${key}: ${error.code}`),
    ...options,
  });
  let calls = 0;
  let answer: () => Promise<string> = async () => `answer ${calls}`;
  const api = () => {
    calls += 1;
    return answer();
  };
  return {
    cache,
    stale,
    get: (key = "navigation") => cache.get(key, api),
    calls: () => calls,
    later: (ms: number) => void (time += ms),
    answer: (next: () => Promise<string>) => void (answer = next),
  };
}

const outage = (status?: number) =>
  new PublicApiError(
    status ? "service_unavailable" : "network_error",
    status ? new Response(null, { status }) : undefined,
    null,
  );

test("an answer is used for a minute, then asked for again", async () => {
  const { get, calls, later } = setUp();
  assert.equal(await get(), "answer 1");
  later(MINUTE - 1);
  assert.equal(await get(), "answer 1");
  assert.equal(calls(), 1);
  later(1);
  assert.equal(await get(), "answer 2");
  assert.equal(await get("sitemap"), "answer 3", "each key has its own");
});

test("while the API is down, an answer up to a day old stands in", async () => {
  const { get, later, answer, stale } = setUp();
  await get();
  answer(async () => Promise.reject(outage()));
  later(MINUTE);
  assert.equal(await get(), "answer 1");
  later(24 * HOUR - MINUTE);
  answer(async () => Promise.reject(outage(503)));
  assert.equal(await get(), "answer 1");
  answer(async () => Promise.reject(outage(429)));
  assert.equal(await get(), "answer 1", "an overloaded API counts too");
  assert.deepEqual(stale, [
    "navigation: network_error",
    "navigation: service_unavailable",
    "navigation: service_unavailable",
  ]);

  later(1);
  await assert.rejects(get(), { code: "service_unavailable" }, "older than a day");
  await assert.rejects(get("unknown"), { code: "service_unavailable" }, "nothing to stand in");
});

test("a refusal is no outage: it is not hidden behind an old answer", async () => {
  const { get, later, answer } = setUp();
  await get();
  later(MINUTE);
  const refusal = new PublicApiError("api_key_invalid", new Response(null, { status: 401 }), null);
  answer(async () => Promise.reject(refusal));
  await assert.rejects(get(), { code: "api_key_invalid" });
  answer(async () => Promise.reject(new Error("bug")));
  await assert.rejects(get(), { message: "bug" });
});

test("a purge makes every answer old, but keeps it as the stand-in", async () => {
  const { cache, get, calls, answer } = setUp();
  await get();
  await get("sitemap");
  cache.purge();
  assert.equal(await get(), "answer 3");
  assert.equal(calls(), 3);
  answer(async () => Promise.reject(outage()));
  assert.equal(await get("sitemap"), "answer 2", "the API went down right after the change");
});

test("who asks at the same time waits for the same answer", async () => {
  const { get, calls } = setUp();
  const [first, second] = await Promise.all([get(), get()]);
  assert.deepEqual([first, second, calls()], ["answer 1", "answer 1", 1]);
});

test("an answer asked for before a purge does not count as fresh", async () => {
  const { cache, get, calls, answer } = setUp();
  let release!: (value: string) => void;
  answer(() => new Promise((resolve) => (release = resolve)));
  const before = get();
  cache.purge();
  answer(async () => "after the change");
  assert.equal(await get(), "after the change", "not the load from before");
  release("before the change");
  assert.equal(await before, "before the change");
  assert.equal(await get(), "after the change", "the newer answer stays");
  assert.equal(calls(), 2);

  // Without a newer one, the old answer is stored, but asked for again next time.
  answer(() => new Promise((resolve) => (release = resolve)));
  const old = get("sitemap");
  cache.purge();
  release("old");
  assert.equal(await old, "old");
  answer(async () => "new");
  assert.equal(await get("sitemap"), "new");
});

test("keeps at most as many answers as allowed, the oldest go", async () => {
  const { get, calls } = setUp({ maxEntries: 2 });
  await get("a");
  await get("b");
  await get("a");
  await get("c");
  assert.equal(calls(), 3);
  await get("c");
  await get("b");
  assert.equal(calls(), 3, "b and c stayed");
  await get("a");
  assert.equal(calls(), 4, "a went first");
});

test("stands in quietly unless told whom to tell", async () => {
  let time = 0;
  const cache = createApiCache({ now: () => time });
  await cache.get("navigation", async () => "answer");
  time += MINUTE;
  assert.equal(await cache.get("navigation", async () => Promise.reject(outage())), "answer");
});
