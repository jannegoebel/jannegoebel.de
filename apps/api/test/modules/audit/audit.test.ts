import t from "tap";
import type { AuditEvent, AuditEventPage } from "../../../src/modules/audit/schemas.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { signedIn } from "../../helpers/auth.ts";
import { captureLogs } from "../../helpers/log-capture.ts";

const FIREFOX =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:146.0) Gecko/20100101 Firefox/146.0";
const client = { ip: "203.0.113.77", userAgent: FIREFOX };

type App = Awaited<ReturnType<typeof buildTestApp>>;

/** An app with the User signed in and an empty audit log, which signing in wrote to. */
async function signedInApp(t: Parameters<typeof buildTestApp>[0]) {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  await app.mongo.database.collection("audit-events").deleteMany({});
  cookies.set(app, cookie);
  return app;
}
const cookies = new WeakMap<App, string>();

const list = async (app: App, query = "") => {
  const cookie = cookies.get(app);
  const response = await app.inject({
    url: `/internal/v1/audit-events${query}`,
    ...(cookie && { headers: { cookie } }),
  });
  return { status: response.statusCode, body: response.json() };
};
const page = async (app: App, query?: string) =>
  (await list(app, query)).body.data as AuditEventPage;

t.test("records what happened, without the full address or the browser's text", async (t) => {
  const app = await signedInApp(t);
  await app.audit.record({ type: "sign_in", outcome: "failed", method: "password", client });
  await app.audit.record({ type: "user.recovered" });

  const { events, next } = await page(app);
  t.equal(next, null);
  t.match(events, [
    { type: "user.recovered", outcome: "succeeded", method: null, device: null, network: null },
    {
      type: "sign_in",
      outcome: "failed",
      method: "password",
      device: { browser: "Firefox", system: "macOS" },
      network: "203.0.113.0/24",
    },
  ]);
  t.ok(Math.abs(Date.now() - Date.parse(events[0]!.at)) < 5_000);

  const stored = await app.mongo.database.collection("audit-events").find().toArray();
  t.notMatch(JSON.stringify(stored), /113\.77|Mozilla/);
});

t.test("pages through the events without gaps or repeats", async (t) => {
  const app = await signedInApp(t);
  for (let index = 0; index < 7; index++) {
    await app.audit.record({ type: index % 2 ? "sign_out" : "sign_in", client });
  }

  const seen: AuditEvent[] = [];
  const sizes: number[] = [];
  let next: string | null = null;
  do {
    const result: AuditEventPage = await page(app, `?limit=3${next ? `&before=${next}` : ""}`);
    seen.push(...result.events);
    sizes.push(result.events.length);
    next = result.next;
    // What happens in between does not shift the pages.
    await app.audit.record({ type: "session.revoked", client });
  } while (next);

  t.same(sizes, [3, 3, 1]);
  t.equal(new Set(seen.map(({ id }) => id)).size, 7);
  t.same(
    seen.map(({ id }) => id),
    seen
      .map(({ id }) => id)
      .toSorted()
      .toReversed(),
    "newest first",
  );
  t.equal((await page(app, "?limit=10")).next, null, "a page that is exactly full is the last");
});

t.test("filters by type and outcome", async (t) => {
  const app = await signedInApp(t);
  await app.audit.record({ type: "sign_in", outcome: "failed", method: "password", client });
  await app.audit.record({ type: "sign_in", method: "google", client });
  await app.audit.record({ type: "sign_out", client });

  const kinds = async (query: string) =>
    (await page(app, query)).events.map(({ type, outcome }) => `${type} ${outcome}`);
  t.same(await kinds("?type=sign_in"), ["sign_in succeeded", "sign_in failed"]);
  t.same(await kinds("?outcome=succeeded"), ["sign_out succeeded", "sign_in succeeded"]);
  t.same(await kinds("?type=sign_in&outcome=failed"), ["sign_in failed"]);
  t.same(await kinds("?type=password.changed"), []);
});

t.test("rejects unknown filters and cursors", async (t) => {
  const app = await signedInApp(t);
  for (const query of ["?type=party", "?outcome=maybe", "?before=xyz", "?limit=0", "?limit=101"]) {
    const { status, body } = await list(app, query);
    t.equal(status, 400, query);
    t.equal(body.message, "validation_failed", query);
  }
});

t.test("is closed to everyone who is not signed in", async (t) => {
  const app = await buildTestApp(t);
  t.match(await list(app), {
    status: 401,
    body: { ok: false, message: "unauthorized", data: null },
  });
});

t.test("MongoDB deletes events after a year", async (t) => {
  const app = await buildTestApp(t);
  const indexes = await app.mongo.database.collection("audit-events").indexes();
  t.match(
    indexes.find(({ key }) => "at" in key),
    { expireAfterSeconds: 31_536_000 },
  );
});

t.test("a lost event is logged and stops nothing", async (t) => {
  const { lines, logger } = captureLogs();
  const app = await buildTestApp(t, { logger });
  t.intercept(app.mongo.database.collection("audit-events").constructor.prototype, "insertOne", {
    value: async () => {
      throw new Error("not writable");
    },
  });

  await t.resolves(app.audit.record({ type: "sign_in", client }));
  t.match(
    lines.find((line) => line.msg === "audit_event_lost"),
    { level: 50, type: "sign_in", outcome: "succeeded", err: { message: "not writable" } },
  );
});

t.test("a failing listener is logged and stops nothing", async (t) => {
  const { lines, logger } = captureLogs();
  const app = await buildTestApp(t, { logger });
  t.intercept(app.alerts, "consider", {
    value: async () => {
      throw new Error("queue gone");
    },
  });
  await app.audit.record({ type: "password.changed", client });
  t.equal(await app.mongo.database.collection("audit-events").countDocuments(), 1);
  t.match(
    lines.find((line) => line.msg === "audit_listener_failed"),
    {
      type: "password.changed",
      err: { message: "queue gone" },
    },
  );
});
