import t from "tap";
import { buildTestApp } from "../helpers/app.ts";
import {
  auditTrail,
  captureMails,
  createUser,
  getAuth,
  PASSWORD,
  postAuth,
  sessionCookie,
  sessionOf,
  signIn,
  tokenFrom,
  USER,
} from "../helpers/auth.ts";

type App = Awaited<ReturnType<typeof buildTestApp>>;

/** Another client each time, so the limits per IP stay out of the way. */
let clients = 0;
const nextIp = () => `198.51.100.${++clients}`;

const requestMagicLink = (app: App, email: string = USER.email) =>
  postAuth(app, "/sign-in/magic-link", { email }, { ip: nextIp() });
const requestReset = (app: App, email: string = USER.email) =>
  postAuth(app, "/request-password-reset", { email }, { ip: nextIp() });
const verifyMagicLink = (app: App, token: string, query = "") =>
  getAuth(app, `/magic-link/verify?token=${token}${query}`, { ip: nextIp() });

/** Lets the next mail to the User go out at once instead of a minute later. */
const skipSpacing = (app: App, userId: string) =>
  app.redis.del(`mail-recipient-limit:${userId}:spacing`);

/** What the verification collection holds, as one text. */
const storedVerifications = async (app: App) =>
  JSON.stringify(await app.mongo.database.collection("verification").find().toArray());

t.test("a magic link signs in once", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  const user = await createUser(app);

  const requested = await requestMagicLink(app);
  t.same([requested.statusCode, requested.json()], [200, { status: true }]);
  t.match(mails, [
    {
      to: USER.email,
      name: USER.name,
      language: "en",
      template: "magic-link",
      url: /^http:\/\/127\.0\.0\.1:5110\/magic-link#token=\w{32}$/,
    },
  ]);
  const token = tokenFrom(mails[0], "magic-link");
  t.notMatch(await storedVerifications(app), token, "stored as a hash");

  const verified = await verifyMagicLink(app, token);
  t.equal(verified.statusCode, 200);
  t.notOk("token" in verified.json());
  t.match(await sessionOf(app, sessionCookie(verified)), { user: { id: user.id } });

  const again = await verifyMagicLink(app, token);
  t.same(
    [again.statusCode, again.json()],
    [400, { code: "INVALID_TOKEN", message: "INVALID_TOKEN" }],
  );
  t.equal(again.headers.location, undefined);
  t.same(again.cookies, []);

  t.match(await auditTrail(app), [
    { type: "link.requested", outcome: "succeeded", method: "magic_link" },
    { type: "sign_in", outcome: "succeeded", method: "magic_link" },
    { type: "sign_in", outcome: "failed", method: "magic_link" },
  ]);
});

t.test("a magic link expires after 15 minutes", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app);
  await requestMagicLink(app);

  const [stored] = await app.mongo.database.collection("verification").find().toArray();
  const lifetime = stored!.expiresAt.getTime() - stored!.createdAt.getTime();
  t.ok(Math.abs(lifetime - 15 * 60_000) < 1_000, "15 minutes");

  await app.mongo.database
    .collection("verification")
    .updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1_000) } });
  const response = await verifyMagicLink(app, tokenFrom(mails[0], "magic-link"));
  t.same([response.statusCode, response.json().code], [400, "INVALID_TOKEN"]);
});

t.test("a redirect after the link, if asked for, goes only to the dashboard", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app);
  await requestMagicLink(app);
  const token = tokenFrom(mails[0], "magic-link");

  const foreign = await verifyMagicLink(app, token, "&callbackURL=https://evil.example/");
  t.equal(foreign.statusCode, 403);

  const home = await verifyMagicLink(app, token, "&callbackURL=http://127.0.0.1:5110/");
  t.same([home.statusCode, home.headers.location], [302, "http://127.0.0.1:5110/"]);
  sessionCookie(home);
});

t.test("no magic link for unknown or unproven addresses, with the same answer", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app, { emailVerified: false });

  const unknown = await requestMagicLink(app, "stranger@example.test");
  const unproven = await requestMagicLink(app);
  t.same([unknown.statusCode, unknown.json()], [200, { status: true }]);
  t.same([unproven.statusCode, unproven.json()], [200, { status: true }]);
  t.same(mails, []);

  // The address in the request is not kept, not even when it is no one's.
  const trail = await auditTrail(app);
  t.match(
    trail,
    Array(2).fill({ type: "link.requested", outcome: "failed", method: "magic_link" }),
  );
  t.notMatch(JSON.stringify(trail), /example\.test/);

  const invalid = await postAuth(app, "/sign-in/magic-link", { email: "not an address" });
  t.equal(invalid.statusCode, 400);
  t.equal((await auditTrail(app)).length, 2, "nothing to record");
});

t.test("one link a minute and ten an hour to the same person, from any IP", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  const user = await createUser(app);

  await requestMagicLink(app);
  await requestReset(app);
  t.same(
    mails.map(({ template }) => template),
    ["magic-link"],
  );

  for (let index = 0; index < 12; index++) {
    await skipSpacing(app, user.id);
    await requestMagicLink(app);
  }
  t.equal(mails.length, 10);
  t.match((await auditTrail(app)).at(-1), { type: "link.requested", outcome: "failed" });
});

t.test("resetting the password ends every session", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app);
  const before = sessionCookie(await signIn(app));

  const requested = await requestReset(app);
  t.equal(requested.statusCode, 200);
  t.match(mails, [
    { template: "reset-password", url: /^http:\/\/127\.0\.0\.1:5110\/reset-password#token=\w+$/ },
  ]);
  const token = tokenFrom(mails[0], "reset-password");
  t.notMatch(await storedVerifications(app), token, "stored as a hash");

  const tooShort = await postAuth(app, "/reset-password", { token, newPassword: "short" });
  t.same([tooShort.statusCode, tooShort.json().code], [400, "PASSWORD_TOO_SHORT"]);

  const newPassword = "a-new-and-longer-one";
  const reset = await postAuth(app, "/reset-password", { token, newPassword });
  t.equal(reset.statusCode, 200);
  t.equal(await sessionOf(app, before), null, "signed out everywhere");
  t.equal((await signIn(app, {}, PASSWORD)).statusCode, 401);
  t.equal((await signIn(app, { ip: nextIp() }, newPassword)).statusCode, 200);

  const again = await postAuth(app, "/reset-password", {
    token,
    newPassword: "yet-another-password",
  });
  t.same([again.statusCode, again.json().code], [400, "INVALID_TOKEN"]);

  t.match(
    (await auditTrail(app)).map(({ type, outcome }) => `${type} ${outcome}`),
    [
      "sign_in succeeded",
      "password.reset_requested succeeded",
      "password.reset failed",
      "password.reset succeeded",
      "sign_in failed",
      "sign_in.new_device succeeded",
      "password.reset failed",
    ],
  );
});

t.test("no reset link for unknown or unproven addresses, with the same answer", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app, { emailVerified: false });

  const answers = [await requestReset(app, "stranger@example.test"), await requestReset(app)];
  t.same(
    answers.map((response) => [response.statusCode, response.json()]),
    Array(2).fill([
      200,
      {
        status: true,
        message: "If this email exists in our system, check your email for the reset link",
      },
    ]),
  );
  t.same(mails, []);
  t.match(
    await auditTrail(app),
    Array(2).fill({ type: "password.reset_requested", outcome: "failed" }),
  );

  const invalid = await postAuth(app, "/request-password-reset", { email: "not an address" });
  t.equal(invalid.statusCode, 400);
  t.equal((await auditTrail(app)).length, 2, "nothing to record");
});

t.test("confirming the address needs the link and the password", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  const user = await createUser(app, { emailVerified: false });

  const requested = await postAuth(app, "/send-verification-email", { email: USER.email });
  t.equal(requested.statusCode, 200);
  t.match(mails, [
    { template: "verify-email", url: /^http:\/\/127\.0\.0\.1:5110\/verify-email#token=[\w.-]+$/ },
  ]);
  const token = tokenFrom(mails[0], "verify-email");
  const confirm = (body: object) =>
    app.inject({
      method: "POST",
      url: "/internal/v1/email-verification",
      remoteAddress: nextIp(),
      payload: body,
    });

  // A wrong password and a wrong link look the same.
  const attempts = [
    await confirm({ token, password: "not-the-password" }),
    await confirm({ token: "forged", password: PASSWORD }),
  ];
  t.same(
    attempts.map((response) => [response.statusCode, response.json().message]),
    Array(2).fill([400, "email_verification_failed"]),
  );
  t.equal((await signIn(app, { ip: nextIp() })).statusCode, 403, "still unverified");

  const confirmed = await confirm({ token, password: PASSWORD });
  t.same([confirmed.statusCode, confirmed.json().data], [200, null]);
  t.same(confirmed.cookies, [], "confirming does not sign in");
  t.equal((await signIn(app, { ip: nextIp() })).statusCode, 200);

  // better-auth's own way, with the link alone, is closed.
  t.equal((await getAuth(app, `/verify-email?token=${token}`)).statusCode, 404);

  // Once verified, there is nothing more to send.
  await skipSpacing(app, user.id);
  await postAuth(app, "/send-verification-email", { email: USER.email }, { ip: nextIp() });
  t.equal(mails.length, 1);

  t.match(
    (await auditTrail(app)).map(({ type, outcome }) => `${type} ${outcome}`),
    [
      "email.verified failed",
      "email.verified failed",
      "sign_in failed",
      "email.verified succeeded",
      "sign_in succeeded",
    ],
  );
});

t.test("a failure while confirming is a server error, not a bad link", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app, { emailVerified: false });
  t.intercept(app.auth.api, "verifyEmail", {
    value: async () => {
      throw new Error("database gone");
    },
  });
  const response = await app.inject({
    method: "POST",
    url: "/internal/v1/email-verification",
    payload: { token: "anything", password: PASSWORD },
  });
  t.equal(response.statusCode, 500);
});

t.test("without a User there is nothing to confirm", async (t) => {
  const app = await buildTestApp(t);
  const response = await app.inject({
    method: "POST",
    url: "/internal/v1/email-verification",
    payload: { token: "anything", password: PASSWORD },
  });
  t.same([response.statusCode, response.json().message], [400, "email_verification_failed"]);
});

t.test("calls from the server itself send mails but are not recorded", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app);

  await app.auth.api.requestPasswordReset({ body: { email: USER.email } });
  await app.auth.api.signInMagicLink({
    body: { email: "stranger@example.test" },
    headers: new Headers(),
  });
  t.same(
    mails.map(({ template }) => template),
    ["reset-password"],
  );
  t.same(await auditTrail(app), []);
});
