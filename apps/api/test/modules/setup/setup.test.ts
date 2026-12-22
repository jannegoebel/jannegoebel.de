import t from "tap";
import { loggerOptions } from "../../../src/logging/logger.ts";
import {
  generateSetupCode,
  hashSetupCode,
  SETUP_CODE_ALPHABET,
  setupCodeMatches,
} from "../../../src/modules/setup/code.ts";
import { buildTestApp } from "../../helpers/app.ts";
import {
  auditTrail,
  captureMails,
  postAuth,
  sessionCookie,
  tokenFrom,
} from "../../helpers/auth.ts";
import { captureLogs } from "../../helpers/log-capture.ts";

type App = Awaited<ReturnType<typeof buildTestApp>>;

const INPUT = {
  name: "Janne Göbel",
  username: "Janne",
  email: "Janne@Example.test",
  password: "correct-horse-battery",
  language: "de",
};

/** A fresh installation, and the code it printed when it started. */
async function freshInstall(test: Parameters<typeof buildTestApp>[0]) {
  const { lines, logger } = captureLogs(
    loggerOptions({ NODE_ENV: "production", LOG_LEVEL: "info" }),
  );
  const app = await buildTestApp(test, { logger });
  await app.ready();
  const codes = () =>
    lines.filter((line) => line.msg === "setup_open").map((line) => line.setupCode as string);
  return { app, code: codes().at(-1)!, codes, lines };
}

let clients = 0;
const post = (app: App, url: string, payload: object) =>
  app.inject({
    method: "POST",
    url: `/internal/v1${url}`,
    payload,
    remoteAddress: `198.51.100.${++clients}`,
  });
const state = async (app: App) =>
  (await app.inject({ url: "/internal/v1/setup" })).json().data.open as boolean;

t.test("codes are easy to read and compared by hash", async (t) => {
  const code = generateSetupCode();
  t.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  t.notMatch(SETUP_CODE_ALPHABET, /[01OI]/);
  t.ok(setupCodeMatches(` ${code.toLowerCase().replace("-", "")} `, hashSetupCode(code)));
  t.notOk(setupCodeMatches("AAAA-AAAA", hashSetupCode(code)));
});

t.test("sets up the one User with the code from the log", async (t) => {
  const { app, code } = await freshInstall(t);
  const mails = captureMails(app);
  t.match(code, /^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
  t.equal(await state(app), true);

  const wrong = await post(app, "/setup/code", { code: "AAAA-AAAA" });
  t.same([wrong.statusCode, wrong.json().message], [403, "setup_code_invalid"]);
  const right = await post(app, "/setup/code", { code: code.toLowerCase().replace("-", "") });
  t.same([right.statusCode, right.json().data], [200, null]);

  const done = await post(app, "/setup", { ...INPUT, code });
  t.same([done.statusCode, done.json().data], [200, { email: "janne@example.test" }]);
  t.equal(await state(app), false);

  const [user] = await app.mongo.database.collection("user").find().toArray();
  t.match(user, {
    name: "Janne Göbel",
    username: "janne",
    displayUsername: "Janne",
    email: "janne@example.test",
    emailVerified: false,
    language: "de",
  });
  t.match(mails, [{ template: "verify-email", to: "janne@example.test", language: "de" }]);

  // Unverified, signing in fails; with the link and the password it works.
  const early = await postAuth(app, "/sign-in/username", {
    username: "JANNE",
    password: INPUT.password,
  });
  t.equal(early.statusCode, 403);
  const confirmed = await post(app, "/email-verification", {
    token: tokenFrom(mails[0], "verify-email"),
    password: INPUT.password,
  });
  t.equal(confirmed.statusCode, 200);
  const signedIn = await postAuth(
    app,
    "/sign-in/username",
    { username: "JANNE", password: INPUT.password },
    { ip: "203.0.113.200" },
  );
  t.equal(signedIn.statusCode, 200);
  sessionCookie(signedIn);

  t.match(
    (await auditTrail(app)).map(({ type }) => type),
    ["setup.completed", "sign_in", "email.verified", "sign_in"],
  );
});

t.test("once done, setup stays closed and keeps no code", async (t) => {
  const { app, code } = await freshInstall(t);
  captureMails(app);
  await post(app, "/setup", { ...INPUT, code });

  for (const [url, body] of [
    ["/setup/code", { code }],
    ["/setup", { ...INPUT, code }],
  ] as const) {
    const response = await post(app, url, body);
    t.same([response.statusCode, response.json().message], [409, "setup_done"], url);
  }
  t.equal(await app.mongo.database.collection("setup").countDocuments(), 0);
  t.equal(await app.setup.prepareCode(), null, "a restart prints no code");
  t.equal(await app.mongo.database.collection("user").countDocuments(), 1);
});

t.test("each start prints a new code; only its hash is stored", async (t) => {
  const { app, code, codes, lines } = await freshInstall(t);
  const stored = JSON.stringify(await app.mongo.database.collection("setup").find().toArray());
  t.notMatch(stored, code.replace("-", ""));
  t.match(stored, hashSetupCode(code));

  await app.setup.prepareCode();
  const next = codes().at(-1)!;
  t.not(next, code);
  t.equal((await post(app, "/setup/code", { code })).statusCode, 403, "the old one is void");
  t.equal((await post(app, "/setup/code", { code: next })).statusCode, 200);
  t.ok(
    lines.some((line) => line.msg === "setup_open" && line.level === 40),
    "as a warning, which every log level shows",
  );
});

t.test("of two setups at the same time, one wins", async (t) => {
  const { app, code } = await freshInstall(t);
  captureMails(app);
  const results = await Promise.all([
    post(app, "/setup", { ...INPUT, code }),
    post(app, "/setup", { ...INPUT, code, username: "other", email: "other@example.test" }),
  ]);
  t.same(results.map((response) => response.statusCode).sort(), [200, 409]);
  t.equal(await app.mongo.database.collection("user").countDocuments(), 1);
  t.equal(await app.mongo.database.collection("account").countDocuments(), 1);
});

t.test("there can be no second User, not even past the API", async (t) => {
  const { app, code } = await freshInstall(t);
  captureMails(app);
  await post(app, "/setup", { ...INPUT, code });
  const context = await app.auth.$context;
  await t.rejects(
    context.internalAdapter.createUser(
      { name: "Other", email: "other@example.test", emailVerified: true },
      { method: "email-password" },
    ),
    { code: 11000 },
  );
});

t.test("a failed setup leaves nothing behind and can be repeated", async (t) => {
  const { app, code } = await freshInstall(t);
  captureMails(app);
  const context = await app.auth.$context;
  const linkAccount = context.internalAdapter.linkAccount;
  context.internalAdapter.linkAccount = async () => {
    throw new Error("database gone");
  };

  const failed = await post(app, "/setup", { ...INPUT, code });
  t.equal(failed.statusCode, 500);
  t.equal(await app.mongo.database.collection("user").countDocuments(), 0);
  t.equal(await state(app), true);

  context.internalAdapter.linkAccount = linkAccount;
  t.equal((await post(app, "/setup", { ...INPUT, code })).statusCode, 200);
});

t.test("a database failure is a server error, not a taken setup", async (t) => {
  const { app, code } = await freshInstall(t);
  const context = await app.auth.$context;
  const createUser = context.internalAdapter.createUser;
  context.internalAdapter.createUser = async () => {
    throw new Error("database gone");
  };
  t.equal((await post(app, "/setup", { ...INPUT, code })).statusCode, 500);
  context.internalAdapter.createUser = createUser;
  t.equal(await state(app), true);
});

t.test("rejects invalid input", async (t) => {
  const { app, code } = await freshInstall(t);
  const cases = [
    { username: "ja" },
    { username: "janne göbel" },
    { password: "too-short" },
    { email: "janne" },
    { name: " " },
    { language: "fr" },
  ];
  for (const change of cases) {
    const response = await post(app, "/setup", { ...INPUT, code, ...change });
    t.same(
      [response.statusCode, response.json().message],
      [400, "validation_failed"],
      JSON.stringify(change),
    );
  }
  t.equal(await state(app), true);
});

t.test("five tries a minute per client", async (t) => {
  const { app } = await freshInstall(t);
  const attempt = () =>
    app.inject({
      method: "POST",
      url: "/internal/v1/setup/code",
      payload: { code: "AAAA-AAAA" },
      remoteAddress: "2001:db8:1:2::1",
    });
  for (let index = 0; index < 5; index++) t.equal((await attempt()).statusCode, 403);
  const limited = await attempt();
  t.same([limited.statusCode, limited.json().message], [429, "rate_limited"]);
  t.ok(Number(limited.headers["retry-after"]) > 0);

  // Another address in the same IPv6 network is the same client.
  const neighbour = await app.inject({
    method: "POST",
    url: "/internal/v1/setup/code",
    payload: { code: "AAAA-AAAA" },
    remoteAddress: "2001:db8:1:ffff::9",
  });
  t.equal(neighbour.statusCode, 429);
});
