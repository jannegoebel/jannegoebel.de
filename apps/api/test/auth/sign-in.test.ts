import { setTimeout as sleep } from "node:timers/promises";
import { pino } from "pino";
import t from "tap";
import { createApplication } from "../../src/app.ts";
import { AUTH_BASE_PATH, CLIENT_IP_HEADER } from "../../src/auth/auth.ts";
import { AUTH_INDEXES } from "../../src/auth/indexes.ts";
import { AUTH_ENDPOINTS } from "../../src/auth/routes.ts";
import { loggerOptions } from "../../src/logging/logger.ts";
import { buildTestApp } from "../helpers/app.ts";
import {
  auditTrail,
  captureMails,
  createUser,
  getAuth,
  PASSWORD,
  postAuth,
  SESSION_COOKIE,
  sessionCookie,
  sessionOf,
  signIn,
  USER,
} from "../helpers/auth.ts";
import { testEnvironment } from "../helpers/environment.ts";
import { captureLogs } from "../helpers/log-capture.ts";

const firefoxOnMac = { browser: "Firefox", system: "macOS" };

t.test("signs in with email or username and password", async (t) => {
  const app = await buildTestApp(t);
  const user = await createUser(app);

  const byEmail = await signIn(app);
  t.equal(byEmail.statusCode, 200);
  const cookie = byEmail.cookies.find(({ name }) => name === SESSION_COOKIE)!;
  t.match(cookie, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: 30 * 24 * 60 * 60 });
  t.notOk(cookie.secure, "plain http in development and tests");

  const session = await sessionOf(app, sessionCookie(byEmail));
  t.match(session.user, {
    id: user.id,
    email: USER.email,
    username: USER.username,
    language: "en",
  });

  // Usernames do not care about case.
  const byUsername = await postAuth(app, "/sign-in/username", {
    username: "Janne",
    password: PASSWORD,
  });
  t.equal(byUsername.statusCode, 200);
  t.match(await sessionOf(app, sessionCookie(byUsername)), { user: { id: user.id } });

  t.match(await auditTrail(app), [
    { type: "sign_in", outcome: "succeeded", method: "password", device: firefoxOnMac },
    { type: "sign_in", outcome: "succeeded", method: "password", network: "198.51.100.0/24" },
  ]);
});

t.test("scripts never see the session token", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);

  const response = await signIn(app);
  const cookie = sessionCookie(response);
  const token = decodeURIComponent(cookie.split("=")[1]!).split(".")[0]!;
  t.notMatch(response.body, token);
  t.notOk("token" in response.json());

  const session = await getAuth(app, "/get-session", { cookie });
  t.notMatch(session.body, token);
  t.ok(session.json().session.id);
  t.notOk("token" in session.json().session);

  t.equal((await getAuth(app, "/get-session")).body, "null", "nobody signed in");
});

t.test("refuses wrong passwords and unknown names alike", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app);

  const attempts = [
    await signIn(app, {}, "wrong-password"),
    await postAuth(app, "/sign-in/email", { email: "nobody@example.test", password: PASSWORD }),
    await postAuth(app, "/sign-in/username", { username: "janne", password: "wrong-password" }),
    await postAuth(app, "/sign-in/username", { username: "nobody", password: PASSWORD }),
  ];
  t.same(
    attempts.map((response) => [response.statusCode, response.json().code]),
    [
      [401, "INVALID_EMAIL_OR_PASSWORD"],
      [401, "INVALID_EMAIL_OR_PASSWORD"],
      [401, "INVALID_USERNAME_OR_PASSWORD"],
      [401, "INVALID_USERNAME_OR_PASSWORD"],
    ],
  );
  t.ok(attempts.every((response) => response.cookies.length === 0));

  const trail = await auditTrail(app);
  t.match(trail, Array(4).fill({ type: "sign_in", outcome: "failed", method: "password" }));
  // What someone typed is never kept: it may be a password in the wrong field.
  t.notMatch(JSON.stringify(trail), /janne|nobody|wrong-password/);
  t.same(mails, []);
});

t.test("an unverified User cannot sign in, and no mail goes out for it", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app, { emailVerified: false });

  const response = await signIn(app);
  t.equal(response.statusCode, 403);
  t.equal(response.json().code, "EMAIL_NOT_VERIFIED");
  t.same(response.cookies, []);
  t.same(mails, []);
  t.match(await auditTrail(app), [{ type: "sign_in", outcome: "failed" }]);
});

t.test("signing out ends the session; without one there is nothing to record", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const cookie = sessionCookie(await signIn(app));

  t.equal((await postAuth(app, "/sign-out", {}, { cookie })).statusCode, 200);
  t.equal(await sessionOf(app, cookie), null);
  t.equal((await postAuth(app, "/sign-out", {})).statusCode, 200);
  t.equal(
    (await postAuth(app, "/sign-out", {}, { cookie: `${SESSION_COOKIE}=forged` })).statusCode,
    200,
  );

  t.match(
    (await auditTrail(app)).map(({ type }) => type),
    ["sign_in", "sign_out"],
  );
});

t.test("cookies are Secure when the API is served over https", async (t) => {
  const app = await buildTestApp(t, { environment: { SERVER_URL: "https://api.example.test" } });
  await createUser(app);
  const response = await signIn(app);
  t.match(response.cookies, [
    { name: `__Secure-${SESSION_COOKIE}`, secure: true, httpOnly: true },
    { name: "__Secure-jannegoebel.device", secure: true, httpOnly: true },
  ]);
});

t.test("only the paths the dashboard needs exist", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);

  // Endpoints without a path are for calls from the server only.
  const reachable = Object.values(app.auth.api).filter((endpoint) => endpoint.path);
  const endpoints = reachable.flatMap((endpoint) =>
    [endpoint.options.method]
      .flat()
      .filter((method) => method === "GET" || method === "POST")
      .map((method) => `${method} ${endpoint.path}`),
  );
  // The allowlist names a provider where better-auth has a parameter, e.g. `/callback/:id`.
  const matches = (allowed: string, endpoint: string) =>
    new RegExp(`^${endpoint.replaceAll(/:\w+/g, "[^/]+")}$`).test(allowed);
  for (const allowed of AUTH_ENDPOINTS) {
    t.ok(
      endpoints.some((endpoint) => matches(allowed, endpoint)),
      allowed,
    );
  }

  const closed = endpoints.filter((endpoint) => !AUTH_ENDPOINTS.has(endpoint));
  t.ok(closed.includes("POST /sign-up/email"), "no sign-up");
  t.ok(closed.includes("POST /is-username-available"), "the username stays secret");
  t.ok(closed.includes("GET /list-sessions"), "sessions have their own routes");
  t.ok(closed.includes("POST /two-factor/generate-backup-codes"), "codes only by mail");
  for (const endpoint of closed) {
    const [method, path] = endpoint.split(" ") as ["GET" | "POST", string];
    const response = await app.inject({
      method,
      url: `${AUTH_BASE_PATH}${path.replaceAll(/:\w+/g, "x")}`,
      headers: { origin: "http://127.0.0.1:5110" },
      ...(method === "POST" && { payload: {} }),
    });
    t.equal(response.statusCode, 404, endpoint);
  }
});

t.test("the log holds no passwords and no tokens", async (t) => {
  const { lines, logger } = captureLogs(
    loggerOptions({ NODE_ENV: "production", LOG_LEVEL: "debug" }),
  );
  const app = await buildTestApp(t, { logger });
  await createUser(app);
  const cookie = sessionCookie(await signIn(app));
  await signIn(app, {}, "wrong-password");
  await getAuth(app, "/get-session", { cookie });

  const logged = JSON.stringify(lines);
  t.ok(lines.some((line) => line.req?.url === `${AUTH_BASE_PATH}/sign-in/email`));
  t.notMatch(logged, PASSWORD);
  t.notMatch(logged, "wrong-password");
  t.notMatch(logged, decodeURIComponent(cookie.split("=")[1]!).split(".")[0]!);
});

t.test("a client cannot pick the IP better-auth sees", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const cookie = sessionCookie(
    await signIn(app, { ip: "203.0.113.5", headers: { [CLIENT_IP_HEADER]: "192.0.2.99" } }),
  );
  t.equal((await sessionOf(app, cookie)).session.ipAddress, "203.0.113.5");
});

t.test("the start waits for the indexes better-auth wants", async (t) => {
  const app = await buildTestApp(t);
  const names = async () =>
    Object.fromEntries(
      await Promise.all(
        Object.keys(AUTH_INDEXES).map(async (collection) => [
          collection,
          (await app.mongo.database.collection(collection).indexes())
            .map(({ name }) => name)
            .filter((name) => name !== "_id_")
            .sort(),
        ]),
      ),
    );
  const expected = Object.fromEntries(
    Object.entries(AUTH_INDEXES).map(([collection, indexes]) => [
      collection,
      indexes.map(({ name }) => name).sort(),
    ]),
  );

  t.same(await names(), expected, "built before the first request");
  // Had better-auth started others in the background, they would show up by now.
  await sleep(500);
  t.same(await names(), expected, "and no others");
});

t.test("without infrastructure, auth is not there", async (t) => {
  const app = await createApplication({
    environment: testEnvironment(),
    logger: pino({ level: "silent" }),
    connectInfrastructure: false,
  });
  t.teardown(() => app.close());
  t.throws(() => app.auth.handler, /without infrastructure/);
  t.throws(() => app.auth.api, /without infrastructure/);
  t.throws(() => app.auth.$context, /without infrastructure/);
});
