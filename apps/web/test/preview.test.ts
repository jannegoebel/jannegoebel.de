import assert from "node:assert/strict";
import { test } from "node:test";
import { previewCookie, previewTarget, previewUntil } from "../src/lib/preview.ts";

test("the cookie is for this server only, an hour long, secure over https", () => {
  assert.deepEqual(previewCookie("https://jannegoebel.de"), {
    httpOnly: true,
    sameSite: "lax",
    secure: true,
    path: "/",
    maxAge: 3600,
  });
  assert.equal(previewCookie("http://127.0.0.1:4311").secure, false);
});

test("the draft mode only leads to paths of this website", () => {
  assert.equal(
    previewTarget("/projekte/personal-v2?filter=live"),
    "/projekte/personal-v2?filter=live",
  );
  assert.equal(previewTarget("/en"), "/en");
  for (const elsewhere of [
    null,
    "",
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/\t/evil.example",
    "/\n/evil.example",
    "projekte",
  ]) {
    assert.equal(previewTarget(elsewhere), "/", String(elsewhere));
  }
});

test("the end of the draft mode is the time in Berlin", () => {
  assert.equal(previewUntil("2026-12-25T13:32:00.000Z", "de"), "14:32");
  assert.equal(previewUntil("2026-07-01T13:32:00.000Z", "en"), "3:32 PM");
});
