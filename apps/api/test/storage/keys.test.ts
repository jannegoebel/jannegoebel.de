import t from "tap";
import { createKeyBuilder } from "../../src/storage/keys.ts";

t.test("puts every key below the prefix", async (t) => {
  const key = createKeyBuilder("development");
  t.equal(key("uploads/abc/original-x"), "development/uploads/abc/original-x");
  t.equal(
    createKeyBuilder("jannegoebel/next")("uploads/abc/480-x.webp"),
    "jannegoebel/next/uploads/abc/480-x.webp",
  );
});

t.test("rejects keys that could leave the prefix", async (t) => {
  const key = createKeyBuilder("development");
  for (const bad of [
    "",
    "/uploads",
    "uploads/",
    "a//b",
    "../x",
    "a/../b",
    ".",
    "a/.env",
    "a b",
    "a?b",
    "ä",
  ]) {
    t.throws(() => key(bad), { message: /Invalid storage key/ }, bad);
  }
});
