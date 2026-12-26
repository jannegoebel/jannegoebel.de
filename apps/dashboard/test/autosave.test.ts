import assert from "node:assert/strict";
import { test, type TestContext } from "node:test";
import { ApiError } from "../src/lib/api/api-error.ts";
import { createAutosave, failureOf, type SaveProblem } from "../src/lib/content/autosave.ts";

type Page = { revision: number; draft: string };

/** Lets everything run that waits for a promise, without moving the clock. */
const settled = () => new Promise<void>((resolve) => setImmediate(resolve));

const offline = () => new ApiError("network_error");
const conflict = () => new ApiError("page_conflict", { status: 409 });

/**
 * An editor and an API that trims. `answers` says what happens to each save in turn: it works, it
 * fails, or its answer is lost although the draft arrived.
 */
function setUp(t: TestContext) {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  let page: Page = { revision: 1, draft: "" };
  const answers: ("ok" | "lost" | "slow" | Error)[] = [];
  const sends: { at: number; content: string; revision: number }[] = [];
  const invalid: SaveProblem[][] = [];
  const waiting: (() => void)[] = [];
  const store = (content: string) => {
    page = { revision: page.revision + 1, draft: content.trim() };
    return page;
  };
  const autosave = createAutosave<string, Page>({
    saved: page,
    content: "",
    same: (a, b) => a === b,
    check: (content) =>
      content.includes("ungültig") ? [{ path: "blocks.0.url", code: "invalid_url" }] : [],
    send: async (content, revision) => {
      sends.push({ at: Date.now(), content, revision });
      const answer = answers.shift() ?? "ok";
      if (answer === "slow") await new Promise<void>((resolve) => waiting.push(resolve));
      if (answer instanceof Error) throw answer;
      if (revision !== page.revision) throw conflict();
      const stored = store(content);
      if (answer === "lost") throw offline();
      return stored;
    },
    load: async () => page,
    holds: (saved, content) => saved.draft === content.trim(),
    onSaved: () => {},
    onInvalid: (problems) => invalid.push(problems),
  });
  autosave.start();
  return {
    autosave,
    answers,
    sends,
    invalid,
    page: () => page,
    /** Saves in another tab. */
    elsewhere: (content: string) => store(content),
    /** Answers the oldest slow save. */
    answer: async () => {
      waiting.shift()!();
      await settled();
    },
    kind: () => autosave.state().status.kind,
    sent: () => sends.map(({ content }) => content),
    wait: async (ms: number) => {
      t.mock.timers.tick(ms);
      await settled();
    },
  };
}

test("saves 1.5 seconds after the last change", async (t) => {
  const { autosave, wait, sent, kind, page } = setUp(t);
  assert.equal(kind(), "idle");
  autosave.change("a");
  assert.equal(autosave.state().dirty, true);
  await wait(1_400);
  autosave.change("ab");
  await wait(1_499);
  assert.deepEqual(sent(), []);
  assert.equal(kind(), "idle", "nothing flickers while someone types");
  await wait(1);
  assert.deepEqual(sent(), ["ab"]);
  assert.equal(kind(), "saved");
  assert.equal(autosave.state().dirty, false);
  assert.equal(page().draft, "ab");
  await wait(60_000);
  assert.equal(sent().length, 1);
});

test("saves every 10 seconds while someone types on and on", async (t) => {
  const { autosave, wait, sends } = setUp(t);
  for (let count = 1; count <= 21; count++) {
    autosave.change("x".repeat(count));
    await wait(1_000);
  }
  assert.deepEqual(
    sends.map(({ at }) => at),
    [10_000, 20_000],
  );
});

test("sends one at a time; what comes in meanwhile goes with the next", async (t) => {
  const { autosave, answers, answer, wait, sends, kind } = setUp(t);
  answers.push("slow");
  autosave.change("a");
  await wait(1_500);
  assert.equal(kind(), "saving");
  autosave.change("ab");
  await wait(20_000);
  assert.equal(sends.length, 1);
  await answer();
  assert.equal(kind(), "saved");
  assert.equal(autosave.state().dirty, true);
  // It has waited longer than any pause already.
  await wait(0);
  assert.deepEqual(
    sends.map(({ content, revision }) => [content, revision]),
    [
      ["a", 1],
      ["ab", 2],
    ],
  );
  assert.equal(autosave.state().dirty, false);
});

test("going back to the old text while it is on its way saves the old text again", async (t) => {
  const { autosave, answers, answer, wait, page } = setUp(t);
  answers.push("slow");
  autosave.change("a");
  await wait(1_500);
  autosave.change("");
  await answer();
  assert.equal(autosave.state().dirty, true);
  await wait(1_500);
  assert.equal(page().draft, "");
  assert.equal(autosave.state().dirty, false);
});

test("a space at the end is saved without it and does not come back as a change", async (t) => {
  const { autosave, wait, sent, page } = setUp(t);
  autosave.change("Hallo ");
  await wait(1_500);
  assert.equal(page().draft, "Hallo");
  assert.equal(autosave.state().dirty, false);
  await wait(60_000);
  assert.deepEqual(sent(), ["Hallo "]);
});

test("an invalid draft is not sent, and saved as soon as it fits", async (t) => {
  const { autosave, wait, sent, invalid, kind } = setUp(t);
  autosave.change("ungültig");
  await wait(1_500);
  assert.equal(kind(), "invalid");
  assert.deepEqual(invalid, [[{ path: "blocks.0.url", code: "invalid_url" }]]);
  await wait(60_000);
  assert.deepEqual(sent(), []);
  assert.equal(await autosave.flush(), null);
  autosave.change("gut");
  assert.equal(kind(), "invalid", "until it is saved");
  await wait(1_500);
  assert.deepEqual(sent(), ["gut"]);
  assert.equal(kind(), "saved");
});

test("taking the invalid change back leaves nothing to save", async (t) => {
  const { autosave, wait, sent, kind } = setUp(t);
  autosave.change("ungültig");
  await wait(1_500);
  autosave.change("");
  assert.equal(kind(), "idle");
  assert.equal(autosave.state().dirty, false);
  await wait(60_000);
  assert.deepEqual(sent(), []);
});

test("a draft the API refuses waits for a change", async (t) => {
  const { autosave, answers, wait, sent, invalid, kind } = setUp(t);
  const issue = { path: "content.meta.slug.de", code: "slug_taken", message: "" };
  answers.push(new ApiError("slug_taken", { status: 409, issues: [issue] }));
  autosave.change("a");
  await wait(1_500);
  assert.equal(kind(), "invalid");
  assert.deepEqual(invalid, [[{ path: "meta.slug.de", code: "slug_taken" }]]);
  await wait(60_000);
  assert.equal(sent().length, 1);
  autosave.change("b");
  await wait(1_500);
  assert.deepEqual(sent(), ["a", "b"]);
  assert.equal(kind(), "saved");
});

test("a change while the API refuses the one before is tried by itself", async (t) => {
  const { autosave, answers, wait, sent, kind } = setUp(t);
  answers.push(new ApiError("page_not_found", { status: 404 }));
  autosave.change("a");
  t.mock.timers.tick(1_500);
  autosave.change("b");
  await settled();
  assert.equal(kind(), "failed");
  await wait(1_500);
  assert.deepEqual(sent(), ["a", "b"]);
});

test("without network it tries after 5, 15 and 30 seconds, then every 30", async (t) => {
  const { autosave, answers, wait, sends, kind } = setUp(t);
  answers.push(...Array.from({ length: 5 }, offline));
  autosave.change("a");
  await wait(1_500);
  assert.equal(kind(), "retrying");
  // Typing on changes neither the time of the next attempt nor the status.
  await wait(4_000);
  autosave.change("ab");
  await wait(1_000);
  for (const pause of [15_000, 30_000, 30_000, 30_000]) await wait(pause);
  const times = sends.map(({ at }) => at);
  assert.deepEqual(
    times.slice(1).map((at, index) => at - times[index]!),
    [5_000, 15_000, 30_000, 30_000, 30_000],
  );
  assert.equal(sends.at(-1)!.content, "ab");
  assert.equal(kind(), "saved");
  assert.equal(autosave.state().dirty, false);
});

test("saves at once when the network is back", async (t) => {
  const { autosave, answers, wait, sent, kind } = setUp(t);
  autosave.retry();
  answers.push(offline());
  autosave.change("a");
  await wait(1_500);
  autosave.retry();
  await settled();
  assert.equal(sent().length, 2);
  assert.equal(kind(), "saved");
  await wait(60_000);
  assert.equal(sent().length, 2);
});

test("a busy API is given the time it asks for", async (t) => {
  const { autosave, answers, wait, sends } = setUp(t);
  answers.push(new ApiError("rate_limited", { status: 429, retryAfter: 20 }));
  autosave.change("a");
  await wait(1_500);
  await wait(19_999);
  assert.equal(sends.length, 1);
  await wait(1);
  assert.equal(sends.length, 2);
});

test("a save that arrived without its answer is no conflict", async (t) => {
  const { autosave, answers, wait, kind, page } = setUp(t);
  answers.push("lost");
  autosave.change("a ");
  await wait(1_500);
  assert.equal(kind(), "retrying");
  autosave.change("a b");
  await wait(5_000);
  assert.equal(kind(), "saved");
  assert.deepEqual(page(), { revision: 3, draft: "a b" });
  assert.equal(autosave.state().dirty, false);
});

test("taking back a change that may have arrived still saves", async (t) => {
  const { autosave, answers, wait, kind, page } = setUp(t);
  answers.push("lost");
  autosave.change("a");
  await wait(1_500);
  autosave.change("");
  assert.equal(autosave.state().dirty, true);
  await wait(5_000);
  assert.equal(page().draft, "");
  assert.equal(kind(), "saved");
});

test("a conflict stops saving, also when an answer was lost before", async (t) => {
  const { autosave, answers, wait, sent, kind, page, elsewhere } = setUp(t);
  answers.push(offline());
  autosave.change("a");
  await wait(1_500);
  elsewhere("other");
  await wait(5_000);
  assert.equal(kind(), "conflict");
  autosave.change("ab");
  await wait(60_000);
  assert.equal(await autosave.flush(), null);
  assert.equal(sent().length, 2);
  assert.equal(page().draft, "other");
  assert.equal(autosave.state().dirty, true);
});

test("flush saves at once, after the one on its way", async (t) => {
  const { autosave, answers, answer, wait, sent } = setUp(t);
  assert.equal((await autosave.flush())?.revision, 1, "nothing to save");
  answers.push("slow");
  autosave.change("a");
  await wait(1_500);
  autosave.change("ab");
  const flushed = Promise.all([autosave.flush(), autosave.flush()]);
  await answer();
  assert.deepEqual(
    (await flushed).map((page) => page?.revision),
    [3, 3],
  );
  assert.deepEqual(sent(), ["a", "ab"]);
  answers.push(offline());
  autosave.change("abc");
  assert.equal(await autosave.flush(), null);
});

test("nothing is saved while something else changes the page", async (t) => {
  const { autosave, answers, answer, wait, sends, elsewhere } = setUp(t);
  answers.push("slow");
  autosave.change("a");
  await wait(1_500);
  let held = false;
  const hold = autosave.hold().then(() => (held = true));
  await settled();
  assert.equal(held, false, "the one on its way comes first");
  await answer();
  await hold;
  autosave.change("ab");
  await wait(60_000);
  assert.equal(sends.length, 1);
  // E.g. publishing: a new revision, the draft goes on.
  autosave.rebase(elsewhere("a"));
  autosave.release();
  await wait(1_500);
  assert.deepEqual(
    sends.map(({ content, revision }) => [content, revision]),
    [
      ["a", 1],
      ["ab", 3],
    ],
  );
});

test("a replaced draft is the saved one", async (t) => {
  const { autosave, wait, sent, kind, elsewhere } = setUp(t);
  autosave.change("a");
  await autosave.hold();
  autosave.rebase(elsewhere("published"), "published");
  autosave.release();
  assert.equal(kind(), "saved");
  assert.equal(autosave.state().dirty, false);
  await wait(60_000);
  assert.deepEqual(sent(), []);
});

test("a change of the page that brings a draft from elsewhere is a conflict", async (t) => {
  const { autosave, wait, sent, kind, page, elsewhere } = setUp(t);
  autosave.change("a");
  await wait(1_500);
  // Another tab saves, then this one unpublishes: the answer has the other one's draft.
  elsewhere("other");
  autosave.rebase(elsewhere("other"));
  assert.equal(kind(), "conflict");
  assert.equal(autosave.state().saved.revision, 2, "what is shown builds on the old one");
  autosave.change("ab");
  await wait(60_000);
  assert.deepEqual(sent(), ["a"]);
  assert.equal(page().draft, "other");
});

test("a new revision with the same draft is no conflict", async (t) => {
  const { autosave, wait, kind, page, elsewhere } = setUp(t);
  autosave.change("a ");
  await wait(1_500);
  // Published in another tab, or here with an answer that got lost.
  elsewhere("a");
  autosave.change("a b");
  await wait(1_500);
  assert.equal(kind(), "saved");
  assert.deepEqual(page(), { revision: 4, draft: "a b" });
});

test("something else done here goes out for the draft that is known here", async (t) => {
  const { autosave, kind, page, elsewhere } = setUp(t);
  const revisions: number[] = [];
  const discard = async (revision: number) => {
    revisions.push(revision);
    if (revision !== page().revision) throw conflict();
    return elsewhere("published");
  };
  // Only something else changed: once more with the new revision.
  elsewhere("");
  assert.equal((await autosave.perform(discard, "published")).draft, "published");
  assert.deepEqual(revisions, [1, 2]);
  autosave.rebase(page(), "published");
  elsewhere("other");
  await assert.rejects(autosave.perform(discard, "published"), { code: "page_conflict" });
  assert.equal(kind(), "conflict");
  assert.equal(page().draft, "other");
});

test("whatever a lost answer did, the draft that shows is the one that stays", async (t) => {
  const { autosave, wait, kind, page, elsewhere } = setUp(t);
  autosave.change("a");
  await wait(1_500);
  // Discarded, but told that it failed.
  const lost = async () => {
    elsewhere("published");
    throw offline();
  };
  await autosave.hold();
  await assert.rejects(autosave.perform(lost, "published"), { code: "network_error" });
  autosave.release();
  assert.equal(autosave.state().dirty, true);
  await wait(1_500);
  assert.equal(kind(), "saved");
  assert.equal(page().draft, "a");
  assert.equal(autosave.state().dirty, false);
  // Published: the draft is the same, only the revision is new.
  const published = async () => {
    elsewhere("a");
    throw offline();
  };
  await assert.rejects(autosave.perform(published));
  const { revision } = page();
  await wait(1_500);
  assert.equal(kind(), "saved");
  assert.equal(autosave.state().saved.revision, revision);
  // A refusal did nothing.
  const refused = async () => {
    throw new ApiError("page_incomplete", { status: 422 });
  };
  await assert.rejects(autosave.perform(refused));
  assert.equal(autosave.state().dirty, false);
});

test("stops with the editor and goes on when it starts again", async (t) => {
  const { autosave, wait, sent } = setUp(t);
  autosave.change("a");
  autosave.stop();
  await wait(60_000);
  assert.deepEqual(sent(), []);
  autosave.start();
  await wait(1_500);
  assert.deepEqual(sent(), ["a"]);
});

test("listeners hear only what changes", async (t) => {
  const { autosave, wait } = setUp(t);
  const heard: string[] = [];
  const leave = autosave.subscribe(() => {
    const { status, dirty } = autosave.state();
    heard.push(`${status.kind}${dirty ? "*" : ""}`);
  });
  autosave.change("a");
  autosave.change("ab");
  await wait(1_500);
  leave();
  autosave.change("abc");
  assert.deepEqual(heard, ["idle*", "saving*", "saved"]);
});

test("an unknown error is a failure, not a retry", () => {
  assert.deepEqual(failureOf(new TypeError("bug")), { kind: "failed", code: "unknown" });
  assert.equal(failureOf(new ApiError("internal_server_error", { status: 500 })).kind, "retry");
});
