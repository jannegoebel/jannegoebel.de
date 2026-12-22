import t from "tap";
import type { MailMessage } from "../../src/mail/messages.ts";
import { buildTestApp } from "../helpers/app.ts";
import {
  auditTrail,
  captureMails,
  COOKIE_NAMES,
  createUser,
  mergeCookies,
  PASSWORD,
  postAuth,
  sessionCookie,
  sessionOf,
  signIn,
} from "../helpers/auth.ts";

type App = Awaited<ReturnType<typeof buildTestApp>>;

let clients = 0;
const nextIp = () => `198.51.100.${++clients}`;

/** The User with the second factor on, as switched on from the account page. */
async function withSecondFactor(t: Parameters<typeof buildTestApp>[0]) {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  const user = await createUser(app);
  const cookie = sessionCookie(await signIn(app, { ip: nextIp() }));
  const enabled = await postAuth(app, "/two-factor/enable", { password: PASSWORD }, { cookie });
  if (enabled.statusCode !== 200) throw new Error(`Switching on failed: ${enabled.body}`);
  await app.mongo.database.collection("audit-events").deleteMany({});
  // better-auth replaced the session it was switched on from.
  return { app, mails, user, cookie: mergeCookies(enabled, cookie) };
}

/** The code of the last mail. */
function codeOf(mails: MailMessage[]): string {
  const mail = mails.at(-1);
  if (mail?.template !== "sign-in-code") throw new Error("Expected a code mail");
  return mail.code;
}

/** Signs in with the password and asks for a code; returns the cookies for the next step. */
async function passwordStep(app: App, cookie = "") {
  const ip = nextIp();
  const response = await signIn(app, { ip, ...(cookie && { cookie }) });
  return { response, ip, cookie: mergeCookies(response, cookie) };
}

t.test("switching the second factor on needs the password and gives codes by mail", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const cookie = sessionCookie(await signIn(app));

  const wrong = await postAuth(
    app,
    "/two-factor/enable",
    { password: "wrong-password" },
    { cookie },
  );
  t.same([wrong.statusCode, wrong.json().code], [400, "INVALID_PASSWORD"]);

  // An authenticator app is not on offer, whatever the client asks for.
  const enabled = await postAuth(
    app,
    "/two-factor/enable",
    { password: PASSWORD, method: "totp" },
    { cookie },
  );
  t.same([enabled.statusCode, enabled.json()], [200, { method: "otp" }]);
  const me = await app.inject({
    url: "/internal/v1/me",
    headers: { cookie: mergeCookies(enabled, cookie) },
  });
  t.equal(me.json().data.secondFactor, true);

  t.match(
    (await auditTrail(app)).map(({ type, outcome }) => `${type} ${outcome}`),
    ["sign_in succeeded", "second_factor.enabled failed", "second_factor.enabled succeeded"],
  );
});

t.test("after the password, a code by mail completes the sign-in", async (t) => {
  const { app, mails, user } = await withSecondFactor(t);

  const { response, ip, cookie } = await passwordStep(app);
  t.same(
    [response.statusCode, response.json()],
    [200, { twoFactorRedirect: true, twoFactorMethods: ["otp"] }],
  );
  t.notOk(
    response.cookies.some(({ name, value }) => name === COOKIE_NAMES.session && value),
    "no session yet",
  );

  const sent = await postAuth(app, "/two-factor/send-otp", {}, { cookie, ip });
  t.equal(sent.statusCode, 200);
  t.match(mails.at(-1), { template: "sign-in-code", to: user.email, code: /^\d{6}$/ });
  const code = codeOf(mails);
  t.notMatch(
    JSON.stringify(await app.mongo.database.collection("verification").find().toArray()),
    code,
  );

  const wrongCode = code === "000000" ? "111111" : "000000";
  const wrong = await postAuth(app, "/two-factor/verify-otp", { code: wrongCode }, { cookie, ip });
  t.same([wrong.statusCode, wrong.json().code], [401, "INVALID_CODE"]);

  const verified = await postAuth(app, "/two-factor/verify-otp", { code }, { cookie, ip });
  t.equal(verified.statusCode, 200);
  t.notOk("token" in verified.json());
  t.match(await sessionOf(app, sessionCookie(verified)), { user: { id: user.id } });

  t.match(
    (await auditTrail(app)).map(({ type, outcome, method }) => `${type} ${outcome} ${method}`),
    ["sign_in failed password_and_code", "sign_in.new_device succeeded password_and_code"],
  );
});

t.test("a code works for five minutes and five tries", async (t) => {
  const { app, mails } = await withSecondFactor(t);
  const { cookie, ip } = await passwordStep(app);
  await postAuth(app, "/two-factor/send-otp", {}, { cookie, ip });
  const code = codeOf(mails);
  const wrongCode = code === "000000" ? "111111" : "000000";

  for (let index = 0; index < 5; index++) {
    await postAuth(app, "/two-factor/verify-otp", { code: wrongCode }, { cookie, ip: nextIp() });
  }
  const locked = await postAuth(app, "/two-factor/verify-otp", { code }, { cookie, ip: nextIp() });
  t.same([locked.statusCode, locked.json().code], [400, "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE"]);

  const second = await passwordStep(app);
  await postAuth(app, "/two-factor/send-otp", {}, { cookie: second.cookie, ip: second.ip });
  const [stored] = await app.mongo.database
    .collection("verification")
    .find({ expiresAt: { $exists: true } })
    .sort({ createdAt: -1 })
    .limit(1)
    .toArray();
  const lifetime = stored!.expiresAt.getTime() - stored!.createdAt.getTime();
  t.ok(Math.abs(lifetime - 5 * 60_000) < 1_000, "five minutes");

  await app.mongo.database
    .collection("verification")
    .updateMany({ _id: stored!._id }, { $set: { expiresAt: new Date(Date.now() - 1_000) } });
  const expired = await postAuth(
    app,
    "/two-factor/verify-otp",
    { code: codeOf(mails) },
    { cookie: second.cookie, ip: nextIp() },
  );
  t.same([expired.statusCode, expired.json().code], [400, "OTP_HAS_EXPIRED"]);
});

t.test("a new code after 30 seconds, and ten mails an hour at most", async (t) => {
  const { app, mails, user } = await withSecondFactor(t);
  const { cookie, ip } = await passwordStep(app);

  t.equal((await postAuth(app, "/two-factor/send-otp", {}, { cookie, ip })).statusCode, 200);
  const again = await postAuth(app, "/two-factor/send-otp", {}, { cookie, ip });
  t.equal(again.statusCode, 429);
  t.ok(Number(again.headers["retry-after"]) <= 30);

  await app.redis.set(`mail-recipient-limit:${user.id}:hourly`, "10", "EX", 3600);
  const before = mails.length;
  t.equal(
    (await postAuth(app, "/two-factor/send-otp", {}, { cookie, ip: nextIp() })).statusCode,
    200,
  );
  t.equal(mails.length, before, "the answer is the same, but no mail goes out");
});

t.test("a trusted device skips the code for 30 days", async (t) => {
  const { app, mails } = await withSecondFactor(t);
  const { cookie, ip } = await passwordStep(app);
  await postAuth(app, "/two-factor/send-otp", {}, { cookie, ip });
  const verified = await postAuth(
    app,
    "/two-factor/verify-otp",
    { code: codeOf(mails), trustDevice: true },
    { cookie, ip },
  );
  t.match(
    verified.cookies.find(({ name }) => name === COOKIE_NAMES.trustDevice),
    {
      httpOnly: true,
      maxAge: 30 * 24 * 60 * 60,
    },
  );
  const device = mergeCookies(verified);

  const again = await signIn(app, { cookie: device, ip: nextIp() });
  t.equal(again.statusCode, 200);
  sessionCookie(again);
  t.match((await auditTrail(app)).at(-1), {
    type: "sign_in",
    outcome: "succeeded",
    method: "password",
  });

  // Another browser still needs a code.
  t.match((await passwordStep(app)).response.json(), { twoFactorRedirect: true });
});

t.test("the second factor follows the password only", async (t) => {
  const { app, mails } = await withSecondFactor(t);
  await postAuth(app, "/sign-in/magic-link", { email: "janne@example.test" }, { ip: nextIp() });
  const token = new URL((mails.at(-1) as { url: string }).url).hash.replace("#token=", "");
  const verified = await app.inject({
    url: `/internal/v1/auth/magic-link/verify?token=${token}`,
    remoteAddress: nextIp(),
  });
  t.equal(verified.statusCode, 200);
  sessionCookie(verified);
});

t.test("codes are only for signing in", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const cookie = sessionCookie(await signIn(app));
  for (const path of ["/two-factor/send-otp", "/two-factor/verify-otp"]) {
    const response = await postAuth(app, path, { code: "123456" }, { cookie });
    t.same([response.statusCode, response.json().code], [400, "ALREADY_SIGNED_IN"], path);
  }
});

t.test("switching it off needs the password; changes need a fresh sign-in", async (t) => {
  const { app, cookie } = await withSecondFactor(t);

  const wrong = await postAuth(
    app,
    "/two-factor/disable",
    { password: "wrong-password" },
    { cookie },
  );
  t.same([wrong.statusCode, wrong.json().code], [400, "INVALID_PASSWORD"]);

  // Signed in more than an hour ago: nothing about signing in can change.
  const sessions = app.mongo.database.collection("session");
  await sessions.updateMany({}, { $set: { createdAt: new Date(Date.now() - 61 * 60_000) } });
  const attempts = [
    ["/two-factor/disable", { password: PASSWORD }],
    ["/two-factor/enable", { password: PASSWORD }],
    ["/change-password", { currentPassword: PASSWORD, newPassword: "another-long-password" }],
    ["/unlink-account", { providerId: "google" }],
    ["/link-social", { provider: "google", callbackURL: "http://127.0.0.1:5110/account" }],
  ] as const;
  for (const [path, body] of attempts) {
    const response = await postAuth(app, path, body, { cookie });
    t.same([response.statusCode, response.json().code], [403, "SESSION_NOT_FRESH"], path);
  }

  await sessions.updateMany({}, { $set: { createdAt: new Date() } });
  const disabled = await postAuth(app, "/two-factor/disable", { password: PASSWORD }, { cookie });
  t.equal(disabled.statusCode, 200);
  t.equal(
    (await signIn(app, { ip: nextIp() })).json().twoFactorRedirect,
    undefined,
    "no code any more",
  );

  // Refused for staleness, nothing was tried, so nothing is recorded.
  t.match(
    (await auditTrail(app)).map(({ type, outcome }) => `${type} ${outcome}`),
    [
      "second_factor.disabled failed",
      "second_factor.disabled succeeded",
      "sign_in.new_device succeeded",
    ],
  );
});
