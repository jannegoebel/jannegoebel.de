import { readFileSync } from "node:fs";
import t from "tap";
import { resolveCommit, VERSION } from "../../src/config/version.ts";

t.test("VERSION is the platform version from the root package.json", async (t) => {
  const root = JSON.parse(
    readFileSync(new URL("../../../../package.json", import.meta.url), "utf8"),
  );
  t.equal(root.name, "jannegoebel.de");
  t.equal(VERSION, root.version);
});

t.test("resolveCommit prefers GIT_COMMIT", async (t) => {
  t.equal(
    resolveCommit("57a87fa", () => t.fail("git is not asked") as never),
    "57a87fa",
  );
});

t.test("resolveCommit asks git without GIT_COMMIT", async (t) => {
  t.equal(
    resolveCommit(undefined, () => "dc18d40\n"),
    "dc18d40",
  );
  t.match(resolveCommit(undefined), /^[0-9a-f]{7,40}$/, "the real repository");
});

t.test("resolveCommit gives null when git fails or answers nonsense", async (t) => {
  t.equal(
    resolveCommit(undefined, () => {
      throw new Error("not a git repository");
    }),
    null,
  );
  t.equal(
    resolveCommit(undefined, () => "fatal: something\n"),
    null,
  );
});
