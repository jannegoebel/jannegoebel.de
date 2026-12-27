import assert from "node:assert/strict";
import { test } from "node:test";
import { environmentProblems } from "../src/config/environment.ts";

const API_KEY = `jg_${"k".repeat(43)}`;
const WEBSITE_PURGE_SECRET = "a-purge-secret-that-is-long-enough";
const BIRTH_DATE = "2000-02-29";

test("accepts http(s) URLs, an API key, a purge secret and a birth date", () => {
  const source = {
    API_URL: "http://127.0.0.1:4110",
    WEBSITE_URL: "https://example.org",
    API_KEY,
    WEBSITE_PURGE_SECRET,
    BIRTH_DATE,
  };
  assert.deepEqual(environmentProblems(source), []);
});

test("names missing, blank and invalid variables without their values", () => {
  assert.deepEqual(environmentProblems({}), [
    "API_URL is not set",
    "WEBSITE_URL is not set",
    "API_KEY is not set; create one with pnpm --filter api api-keys:create website",
    "WEBSITE_PURGE_SECRET is not set; use the same as the API",
    "BIRTH_DATE is not set",
  ]);
  assert.deepEqual(
    environmentProblems({
      API_URL: " ",
      WEBSITE_URL: "ftp://secret",
      API_KEY: "secret",
      WEBSITE_PURGE_SECRET,
      BIRTH_DATE,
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
      BIRTH_DATE,
    }),
    ["API_URL must be an http(s) URL"],
  );
});

test("wants the purge secret with at least 32 characters", () => {
  const source = {
    API_URL: "http://127.0.0.1:4110",
    WEBSITE_URL: "https://example.org",
    API_KEY,
    BIRTH_DATE,
  };
  assert.deepEqual(environmentProblems({ ...source, WEBSITE_PURGE_SECRET: " " }), [
    "WEBSITE_PURGE_SECRET is not set; use the same as the API",
  ]);
  assert.deepEqual(environmentProblems({ ...source, WEBSITE_PURGE_SECRET: "short" }), [
    "WEBSITE_PURGE_SECRET must be at least 32 characters",
  ]);
});

test("wants the birth date as a day of the calendar and does not repeat it", () => {
  const source = {
    API_URL: "http://127.0.0.1:4110",
    WEBSITE_URL: "https://example.org",
    API_KEY,
    WEBSITE_PURGE_SECRET,
  };
  for (const birthDate of ["29.02.2000", "2001-02-29", "2000-13-01", "2000-2-9", "secret"]) {
    assert.deepEqual(environmentProblems({ ...source, BIRTH_DATE: birthDate }), [
      "BIRTH_DATE must be a day such as 2000-12-31",
    ]);
  }
});
