import assert from "node:assert/strict";
import { test } from "node:test";
import { environmentProblems } from "../src/config/environment.ts";

const API_KEY = `jg_${"k".repeat(43)}`;

test("accepts http(s) URLs and an API key", () => {
  const source = { API_URL: "http://127.0.0.1:4110", WEBSITE_URL: "https://example.org", API_KEY };
  assert.deepEqual(environmentProblems(source), []);
});

test("names missing, blank and invalid variables without their values", () => {
  assert.deepEqual(environmentProblems({}), [
    "API_URL is not set",
    "WEBSITE_URL is not set",
    "API_KEY is not set; create one with pnpm --filter api api-keys:create website",
  ]);
  assert.deepEqual(
    environmentProblems({ API_URL: " ", WEBSITE_URL: "ftp://secret", API_KEY: "secret" }),
    [
      "API_URL is not set",
      "WEBSITE_URL must be an http(s) URL",
      "API_KEY must look like an API key (jg_ and 43 characters)",
    ],
  );
  assert.deepEqual(environmentProblems({ API_URL: "secret", WEBSITE_URL: "http://a", API_KEY }), [
    "API_URL must be an http(s) URL",
  ]);
});
