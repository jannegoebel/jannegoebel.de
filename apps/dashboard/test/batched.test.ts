import assert from "node:assert/strict";
import { test } from "node:test";
import { batched } from "../src/lib/uploads/batched.ts";

test("ids asked for at once go out together, each once, in parts of the limit", async () => {
  const requests: string[][] = [];
  const one = batched(async (ids) => {
    requests.push(ids);
    return ids.filter((id) => id !== "gone").map((id) => ({ id }));
  }, 2);
  const found = await Promise.all(["a", "gone", "a", "b"].map(one));
  assert.deepEqual(found, [{ id: "a" }, null, { id: "a" }, { id: "b" }]);
  assert.deepEqual(requests, [["a", "gone"], ["b"]]);
  await one("a");
  assert.equal(requests.length, 3, "later is a request of its own");
});

test("a failed request fails for everyone in it, and the next one is tried", async () => {
  let fails = true;
  const one = batched<{ id: string }>(async (ids) => {
    if (fails) throw new Error("offline");
    return ids.map((id) => ({ id }));
  }, 200);
  const results = await Promise.allSettled([one("a"), one("b")]);
  assert.deepEqual(
    results.map(({ status }) => status),
    ["rejected", "rejected"],
  );
  fails = false;
  assert.deepEqual(await one("a"), { id: "a" });
});
