import assert from "node:assert/strict";
import { test } from "node:test";
import { environmentProblems } from "../src/config/environment.ts";

test("accepts http(s) URLs", () => {
  const source = { API_URL: "http://127.0.0.1:4110", WEBSITE_URL: "https://example.org" };
  assert.deepEqual(environmentProblems(source), []);
});

test("names missing, blank and invalid variables without their values", () => {
  assert.deepEqual(environmentProblems({}), ["API_URL is not set", "WEBSITE_URL is not set"]);
  assert.deepEqual(environmentProblems({ API_URL: " ", WEBSITE_URL: "ftp://secret" }), [
    "API_URL is not set",
    "WEBSITE_URL must be an http(s) URL",
  ]);
  assert.deepEqual(environmentProblems({ API_URL: "secret", WEBSITE_URL: "http://a" }), [
    "API_URL must be an http(s) URL",
  ]);
});
