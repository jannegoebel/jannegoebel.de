import { ObjectId } from "mongodb";
import t from "tap";
import { buildTestApp } from "../../helpers/app.ts";
import {
  auditTrail,
  DASHBOARD_ORIGIN,
  PASSWORD,
  postAuth,
  sessionCookie,
  signedIn,
  signIn,
  USER,
} from "../../helpers/auth.ts";

type App = Awaited<ReturnType<typeof buildTestApp>>;
const GOOGLE = {
  GOOGLE_CLIENT_ID: "google-client-id",
  GOOGLE_CLIENT_SECRET: "google-client-secret",
};
const CHROME_ON_WINDOWS =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0 Safari/537.36";

function call(
  app: App,
  method: "GET" | "PATCH" | "DELETE",
  url: string,
  cookie: string,
  payload?: object,
) {
  return app.inject({
    method,
    url: `/internal/v1${url}`,
    headers: { cookie, origin: DASHBOARD_ORIGIN },
    ...(payload && { payload }),
  });
}

t.test("shows the signed-in User", async (t) => {
  const app = await buildTestApp(t);
  const { userId, cookie } = await signedIn(app);

  const response = await call(app, "GET", "/me", cookie);
  t.equal(response.statusCode, 200);
  const me = response.json().data;
  t.match(me, {
    id: userId,
    name: USER.name,
    username: USER.username,
    email: USER.email,
    language: "en",
    secondFactor: false,
    password: { changedAt: String },
    google: null,
  });
});

t.test("tells when the password changed and whether Google is linked", async (t) => {
  const app = await buildTestApp(t, { environment: GOOGLE });
  const { userId, cookie } = await signedIn(app);
  const before = (await call(app, "GET", "/me", cookie)).json().data;
  t.same(before.google, { linkedAt: null }, "offered, not linked");

  const changed = await postAuth(
    app,
    "/change-password",
    { currentPassword: PASSWORD, newPassword: "another-long-password" },
    { cookie },
  );
  const newCookie = sessionCookie(changed);
  const linkedAt = new Date("2026-12-01T10:00:00Z");
  await app.mongo.database.collection("account").insertOne({
    userId: new ObjectId(userId),
    providerId: "google",
    accountId: "google-account-id",
    createdAt: linkedAt,
    updatedAt: linkedAt,
  });

  const me = (await call(app, "GET", "/me", newCookie)).json().data;
  t.ok(me.password.changedAt > before.password.changedAt, "a later date");
  t.same(me.google, { linkedAt: linkedAt.toISOString() });
});

t.test("changes name and language, nothing else", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);

  const response = await call(app, "PATCH", "/me", cookie, {
    name: "  Janne G.  ",
    language: "de",
  });
  t.equal(response.statusCode, 200);
  t.match(response.json().data, { name: "Janne G.", language: "de", username: USER.username });

  const ignored = await call(app, "PATCH", "/me", cookie, { email: "other@example.test" });
  t.equal(ignored.statusCode, 200);
  t.equal(ignored.json().data.email, USER.email);

  for (const body of [{ name: "  " }, { name: "x".repeat(101) }, { language: "fr" }]) {
    const invalid = await call(app, "PATCH", "/me", cookie, body);
    t.equal(invalid.statusCode, 400, JSON.stringify(body));
    t.equal(invalid.json().message, "validation_failed");
  }
});

t.test("lists the sessions, this one first, without tokens", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app, { ip: "203.0.113.7" });
  const other = await signIn(app, {
    ip: "2001:db8:4f2:1::9",
    headers: { "user-agent": CHROME_ON_WINDOWS },
  });
  // One that ran out is no longer there.
  await app.mongo.database.collection("session").insertOne({
    userId: (await app.mongo.database.collection("user").findOne())!._id,
    token: "expired-token",
    expiresAt: new Date(Date.now() - 1_000),
    createdAt: new Date(),
    updatedAt: new Date(),
    lastActiveAt: new Date(),
  });

  const response = await call(app, "GET", "/me/sessions", cookie);
  t.equal(response.statusCode, 200);
  const sessions = response.json().data;
  t.match(sessions, [
    {
      current: true,
      device: { browser: "Firefox", system: "macOS" },
      network: "203.0.113.0/24",
      signedInAt: String,
      lastActiveAt: String,
    },
    {
      current: false,
      device: { browser: "Chrome", system: "Windows" },
      network: "2001:db8:4f2::/48",
    },
  ]);
  t.equal(sessions.length, 2);
  const otherToken = decodeURIComponent(sessionCookie(other).split("=")[1]!).split(".")[0]!;
  t.notMatch(response.body, otherToken);
  t.notMatch(response.body, /token/i);
});

t.test("ends another session at once", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const other = sessionCookie(await signIn(app, { ip: "198.51.100.9" }));
  const otherId = (await call(app, "GET", "/me/sessions", cookie)).json().data[1].id;

  const ended = await call(app, "DELETE", `/me/sessions/${otherId}`, cookie);
  t.same([ended.statusCode, ended.json()], [200, { ok: true, message: "ok", data: null }]);
  t.equal((await call(app, "GET", "/me", other)).statusCode, 401);
  t.equal((await call(app, "GET", "/me", cookie)).statusCode, 200);

  const again = await call(app, "DELETE", `/me/sessions/${otherId}`, cookie);
  t.same([again.statusCode, again.json().message], [404, "not_found"]);
  const invalid = await call(app, "DELETE", "/me/sessions/not-an-id", cookie);
  t.equal(invalid.statusCode, 400);

  t.match(
    (await auditTrail(app)).map(({ type }) => type),
    ["sign_in", "sign_in", "session.revoked"],
  );
});

t.test("ending this session signs out", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const [current] = (await call(app, "GET", "/me/sessions", cookie)).json().data;
  t.equal((await call(app, "DELETE", `/me/sessions/${current.id}`, cookie)).statusCode, 200);
  t.equal((await call(app, "GET", "/me", cookie)).statusCode, 401);
});

t.test("cannot end the sessions of someone else", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const stranger = await app.mongo.database.collection("session").insertOne({
    userId: new ObjectId(),
    token: "someone-else",
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: new Date(),
    updatedAt: new Date(),
    lastActiveAt: new Date(),
  });

  const response = await call(app, "DELETE", `/me/sessions/${stranger.insertedId}`, cookie);
  t.equal(response.statusCode, 404);
  t.ok(await app.mongo.database.collection("session").findOne({ _id: stranger.insertedId }));
});

t.test("ends all other sessions", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const others = [
    sessionCookie(await signIn(app, { ip: "198.51.100.10" })),
    sessionCookie(await signIn(app, { ip: "198.51.100.11" })),
  ];

  const response = await call(app, "DELETE", "/me/sessions/others", cookie);
  t.same(response.json().data, { ended: 2 });
  for (const other of others) t.equal((await call(app, "GET", "/me", other)).statusCode, 401);
  t.equal((await call(app, "GET", "/me", cookie)).statusCode, 200);

  // With nothing left to end, there is nothing to record.
  t.same((await call(app, "DELETE", "/me/sessions/others", cookie)).json().data, { ended: 0 });
  t.equal((await auditTrail(app)).filter(({ type }) => type === "session.revoked").length, 1);
});

t.test("copes with sessions and accounts that lack details", async (t) => {
  const app = await buildTestApp(t);
  const { userId, cookie } = await signedIn(app);
  const sessions = app.mongo.database.collection("session");
  const bare = (token: string, lastActiveAt: Date) => ({
    userId: new ObjectId(userId),
    token,
    expiresAt: new Date(Date.now() + 60_000),
    createdAt: lastActiveAt,
    updatedAt: lastActiveAt,
    lastActiveAt,
    ipAddress: null,
    userAgent: null,
  });
  await sessions.insertMany([
    bare("older", new Date("2026-12-01T10:00:00Z")),
    bare("newer", new Date("2026-12-10T10:00:00Z")),
  ]);

  const listed = (await call(app, "GET", "/me/sessions", cookie)).json().data;
  t.match(listed, [
    { current: true },
    {
      signedInAt: "2026-12-10T10:00:00.000Z",
      network: null,
      device: { browser: null, system: null },
    },
    { signedInAt: "2026-12-01T10:00:00.000Z" },
  ]);

  // Only Google, no password.
  await app.mongo.database.collection("account").deleteMany({ providerId: "credential" });
  t.equal((await call(app, "GET", "/me", cookie)).json().data.password, null);
});

t.test("asking for the ways to sign in is limited per client", async (t) => {
  const app = await buildTestApp(t);
  const ask = (remoteAddress: string) =>
    app.inject({ url: "/internal/v1/sign-in-methods", remoteAddress });
  for (let index = 0; index < 60; index++) t.equal((await ask("203.0.113.7")).statusCode, 200);
  const limited = await ask("203.0.113.7");
  t.same([limited.statusCode, limited.json().message], [429, "rate_limited"]);
  t.ok(Number(limited.headers["retry-after"]) > 0);
  t.equal((await ask("203.0.113.8")).statusCode, 200, "another client is not affected");
});
