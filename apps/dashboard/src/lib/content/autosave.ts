import { ApiError } from "../api/api-error.ts";

// Saving by itself, without React, so its timing can be tested (test/autosave.test.ts).

/** Saves this long after the last change, … */
export const PAUSE = 1_500;
/** … and while someone types on and on, this long after the first change not sent yet. */
export const LONGEST = 10_000;
/** Without an answer it tries again after these times, then always after the last. */
export const RETRIES = [5_000, 15_000, 30_000] as const;

/** A field that keeps the draft from being saved; the path has its language (`meta.slug.de`). */
export type SaveProblem = { path: string; code: string };

export type SaveStatus =
  /** Nothing was saved here yet. */
  | { kind: "idle" }
  | { kind: "saving" }
  /** Stays until the next attempt, also while something new waits for its pause. */
  | { kind: "saved" }
  /** No answer; `at` is the next attempt. */
  | { kind: "retrying"; code: string; at: number }
  | { kind: "invalid"; problems: SaveProblem[] }
  /** Refused for another reason; the next change tries again. */
  | { kind: "failed"; code: string }
  /** Saved elsewhere: nothing goes out any more until the page is loaded anew. */
  | { kind: "conflict" };

type Failure =
  | { kind: "retry"; code: string; after: number; lost: boolean }
  | { kind: "invalid"; problems: SaveProblem[] }
  | { kind: "failed"; code: string }
  | { kind: "conflict" };

/** The draft was saved elsewhere since the revision it builds on. */
export const isConflict = (code: string): boolean =>
  code === "page_conflict" || code === "legal_page_conflict";

/** What a failed save means for the next one. */
export function failureOf(error: unknown): Failure {
  if (!(error instanceof ApiError)) return { kind: "failed", code: "unknown" };
  if (isConflict(error.code)) return { kind: "conflict" };
  const problems = error.issues.flatMap(({ path, code }) =>
    path.startsWith("content.") ? [{ path: path.slice("content.".length), code }] : [],
  );
  if (problems.length > 0) return { kind: "invalid", problems };
  const limited = error.code === "rate_limited";
  if (limited || error.status === undefined || error.status >= 500) {
    // Without an answer nobody knows whether the draft arrived.
    return {
      kind: "retry",
      code: error.code,
      after: (error.retryAfter ?? 0) * 1000,
      lost: !limited,
    };
  }
  return { kind: "failed", code: error.code };
}

export type AutosaveHandlers<Content, Saved> = {
  /** What the API would refuse; a draft with problems is not sent. */
  check: (content: Content) => SaveProblem[];
  send: (content: Content, revision: number) => Promise<Saved>;
  /** The page as the API has it now, … */
  load: () => Promise<Saved>;
  /** … and whether that is this content, as the API stores it. */
  holds: (saved: Saved, content: Content) => boolean;
  onSaved: (saved: Saved) => void;
  onInvalid: (problems: SaveProblem[]) => void;
};

type Options<Content, Saved> = AutosaveHandlers<Content, Saved> & {
  /** What the API last answered. */
  saved: Saved;
  content: Content;
  same: (a: Content, b: Content) => boolean;
};

export type AutosaveState<Saved> = {
  status: SaveStatus;
  /** Something is not saved yet. */
  dirty: boolean;
  saved: Saved;
};

/**
 * Saves a draft a pause after each change, one request at a time. The draft on the screen is never
 * replaced: it is compared with what was sent, not with the answer, because the API trims texts and
 * a space at the end must survive a pause.
 */
export function createAutosave<Content, Saved extends { revision: number; draft: Content }>(
  options: Options<Content, Saved>,
) {
  const { same } = options;
  let { content, saved } = options;
  let handlers: AutosaveHandlers<Content, Saved> = options;
  /** What the API has, as it was sent. */
  let sent = content;
  /** What the API may have as well: sent without an answer, or left by something else that was. */
  let unsure: Content[] = [];
  let status: SaveStatus = { kind: "idle" };
  let savedHere = false;
  let failures = 0;
  /** The first change that is not on its way yet. */
  let since: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<boolean> | null = null;
  let held = false;
  let stopped = true;

  let state: AutosaveState<Saved> = { status, dirty: false, saved };
  const listeners = new Set<() => void>();

  const isDirty = () => unsure.length > 0 || !same(content, sent);

  function update() {
    const next = { status, dirty: isDirty(), saved };
    if (next.status === state.status && next.dirty === state.dirty && next.saved === state.saved) {
      return;
    }
    state = next;
    for (const listener of listeners) listener();
  }

  /** Nothing is open: back to what was true before the last problem. */
  const settle = () => {
    since = null;
    failures = 0;
    status = { kind: savedHere ? "saved" : "idle" };
  };

  function schedule() {
    clearTimeout(timer);
    if (held || stopped || running || status.kind === "conflict" || !isDirty()) return;
    const now = Date.now();
    since ??= now;
    const at = status.kind === "retrying" ? status.at : Math.min(now + PAUSE, since + LONGEST);
    timer = setTimeout(() => void attempt(), Math.max(0, at - now));
  }

  function accept(what: Content, answer: Saved) {
    sent = what;
    saved = answer;
    unsure = [];
    savedHere = true;
    failures = 0;
    status = { kind: "saved" };
    handlers.onSaved(answer);
  }

  /**
   * After a conflict that may be none: something sent earlier arrived and only its answer was lost,
   * or the draft is still the one known here and something else changed, e.g. what is published.
   * Then goes on from what the API has now, and returns its draft as it was sent.
   */
  async function reconcile(): Promise<Content | undefined> {
    const now = await handlers.load();
    if (now.revision === saved.revision) return undefined;
    const arrived = known(now);
    if (arrived !== undefined) accept(arrived, now);
    return arrived;
  }

  /** The draft of `answer` as it was sent from here; undefined if it was saved elsewhere. */
  const known = (answer: Saved) =>
    same(answer.draft, saved.draft) ? sent : unsure.find((each) => handlers.holds(answer, each));

  function conflict() {
    clearTimeout(timer);
    status = { kind: "conflict" };
    update();
  }

  /** Something else done here failed; without an answer it may have happened all the same. */
  function missed(error: unknown, becomes: Content = sent) {
    const failure = failureOf(error);
    if (failure.kind === "conflict") conflict();
    if (failure.kind !== "retry" || !failure.lost) return;
    // Saving what is shown here finds out, and has the last word.
    unsure.push(becomes);
    schedule();
    update();
  }

  async function deliver(what: Content): Promise<boolean> {
    let failure: Failure;
    try {
      accept(what, await handlers.send(what, saved.revision));
      return true;
    } catch (error) {
      failure = failureOf(error);
    }
    if (failure.kind === "conflict") {
      try {
        const arrived = await reconcile();
        if (arrived !== undefined) return same(what, arrived) || deliver(what);
      } catch (error) {
        failure = failureOf(error);
      }
    }
    if (failure.kind === "retry") {
      if (failure.lost && !unsure.some((each) => same(each, what))) unsure.push(what);
      const wait = Math.max(RETRIES[Math.min(failures, RETRIES.length - 1)]!, failure.after);
      failures++;
      status = { kind: "retrying", code: failure.code, at: Date.now() + wait };
    } else {
      status = failure;
      if (failure.kind === "invalid") handlers.onInvalid(failure.problems);
    }
    return false;
  }

  /** Sends what is there now; false if it is not saved after that. */
  async function attempt(): Promise<boolean> {
    clearTimeout(timer);
    if (held || stopped || status.kind === "conflict") return false;
    const what = content;
    since = null;
    const problems = handlers.check(what);
    if (problems.length > 0) {
      status = { kind: "invalid", problems };
      handlers.onInvalid(problems);
      update();
      return false;
    }
    status = { kind: "saving" };
    running = (async () => {
      const ok = await deliver(what);
      running = null;
      // A refused draft waits for a change; what came in meanwhile is one.
      const { kind } = status as SaveStatus;
      if (ok || kind === "retrying" || content !== what) schedule();
      update();
      return ok;
    })();
    update();
    return running;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    state: () => state,

    /** The handlers as they are now, e.g. after a render. */
    use(next: AutosaveHandlers<Content, Saved>) {
      handlers = next;
    },

    /** Begins, or goes on after `stop`. */
    start() {
      stopped = false;
      schedule();
    },
    stop() {
      stopped = true;
      clearTimeout(timer);
    },

    /** The draft as it is now. */
    change(next: Content) {
      if (next === content) return;
      content = next;
      if (running) since ??= Date.now();
      else if (isDirty()) schedule();
      else if (status.kind !== "conflict") {
        clearTimeout(timer);
        settle();
      }
      update();
    },

    /** Saves now what is not saved yet: the page as the API has it then, `null` if that failed. */
    async flush(): Promise<Saved | null> {
      while (running) await running;
      if (!isDirty()) return saved;
      return (await attempt()) ? saved : null;
    },

    /** The network is back: no need to wait for the next attempt. */
    retry() {
      if (status.kind === "retrying" && !running) void attempt();
    },

    /** Saves nothing until `release`, for something else that changes the page. */
    async hold() {
      held = true;
      clearTimeout(timer);
      while (running) await running;
    },
    release() {
      held = false;
      schedule();
    },

    /**
     * Something else done here that changes the page, only if its draft is the one known here.
     * `becomes` is the draft after it, if it replaces it.
     */
    async perform(action: (revision: number) => Promise<Saved>, becomes?: Content): Promise<Saved> {
      try {
        try {
          return await action(saved.revision);
        } catch (error) {
          if (failureOf(error).kind !== "conflict" || (await reconcile()) === undefined)
            throw error;
          return await action(saved.revision);
        }
      } catch (error) {
        missed(error, becomes);
        throw error;
      }
    },
    missed: (error: unknown) => missed(error),

    /**
     * The page changed by something else done here; `next` if that replaced the draft, too. If not,
     * a draft in the answer that is not from here was saved elsewhere: a conflict.
     */
    rebase(answer: Saved, next?: Content) {
      if (next === undefined) {
        const arrived = known(answer);
        if (arrived === undefined) return conflict();
        if (arrived !== sent) unsure = [];
        sent = arrived;
      }
      saved = answer;
      if (next !== undefined) {
        content = next;
        sent = next;
        unsure = [];
        savedHere = true;
        settle();
      }
      update();
    },
  };
}

export type Autosave<Content, Saved extends { revision: number; draft: Content }> = ReturnType<
  typeof createAutosave<Content, Saved>
>;
