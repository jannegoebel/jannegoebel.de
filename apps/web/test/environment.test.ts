import assert from "node:assert/strict";
import { test } from "node:test";
import { environmentProblems } from "../src/config/environment.ts";

const API_KEY = `jg_${"k".repeat(43)}`;
const WEBSITE_PURGE_SECRET = "a-purge-secret-that-is-long-enough";

test("accepts http(s) URLs, an API key and a purge secret", () => {
  const source = {
    API_URL: "http://127.0.0.1:4110",
    WEBSITE_URL: "https://example.org",
    API_KEY,
    WEBSITE_PURGE_SECRET,
  };
  assert.deepEqual(environmentProblems(source), []);
});

test("names missing, blank and invalid variables without their values", () => {
  assert.deepEqual(environmentProblems({}), [
    "API_URL is not set",
    "WEBSITE_URL is not set",
    "API_KEY is not set; create one with pnpm --filter api api-keys:create website",
    "WEBSITE_PURGE_SECRET is not set; use the same as the API",
  ]);
  assert.deepEqual(
    environmentProblems({
      API_URL: " ",
      WEBSITE_URL: "ftp://secret",
      API_KEY: "secret",
      WEBSITE_PURGE_SECRET,
    }),
    [
      "API_URL is not set",
      "WEBSITE_URL must be an http(s) URL",
      "API_KEY must look like an API key (jg_ and 43 characters)",
    ],
  );
  assert.deepEqual(
    environmentProblems({
      API_URL: "secret",
      WEBSITE_URL: "http://a",
      API_KEY,
      WEBSITE_PURGE_SECRET,
    }),
    ["API_URL must be an http(s) URL"],
  );
});

test("wants the purge secret with at least 32 characters", () => {
  const source = { API_URL: "http://127.0.0.1:4110", WEBSITE_URL: "https://example.org", API_KEY };
  assert.deepEqual(environmentProblems({ ...source, WEBSITE_PURGE_SECRET: " " }), [
    "WEBSITE_PURGE_SECRET is not set; use the same as the API",
  ]);
  assert.deepEqual(environmentProblems({ ...source, WEBSITE_PURGE_SECRET: "short" }), [
    "WEBSITE_PURGE_SECRET must be at least 32 characters",
  ]);
});
