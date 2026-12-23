import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { isSignedPurge, PURGE_MAX_AGE_MS } from "../src/lib/purge.ts";

const SECRET = "a-purge-secret-that-is-long-enough";
const NOW = 1_800_000_000_000;

function headers(timestamp: string, secret = SECRET, signature?: string) {
  return new Headers({
    "x-purge-timestamp": timestamp,
    "x-purge-signature": signature ?? createHmac("sha256", secret).update(timestamp).digest("hex"),
  });
}

test("accepts a recent call signed with the secret", () => {
  assert.ok(isSignedPurge(headers(String(NOW)), SECRET, NOW));
  assert.ok(isSignedPurge(headers(String(NOW - PURGE_MAX_AGE_MS)), SECRET, NOW));
  assert.ok(isSignedPurge(headers(String(NOW + 1000)), SECRET, NOW), "clocks may differ a little");
});

test("refuses another secret, a changed or missing signature and old or odd timestamps", () => {
  assert.ok(
    !isSignedPurge(headers(String(NOW), "another-secret-that-is-long-enough"), SECRET, NOW),
  );
  assert.ok(!isSignedPurge(headers(String(NOW), SECRET, "00"), SECRET, NOW));
  assert.ok(!isSignedPurge(headers(String(NOW), SECRET, "not hex"), SECRET, NOW));
  assert.ok(!isSignedPurge(new Headers(), SECRET, NOW));
  assert.ok(!isSignedPurge(headers(String(NOW - PURGE_MAX_AGE_MS - 1)), SECRET, NOW));
  assert.ok(!isSignedPurge(headers("1e12"), SECRET, NOW));
});
