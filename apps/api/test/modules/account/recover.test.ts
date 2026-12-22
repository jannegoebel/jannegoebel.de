import t from "tap";
import { recoverUser } from "../../../src/modules/account/recover.ts";
import { buildTestApp } from "../../helpers/app.ts";
import {
  auditTrail,
  captureMails,
  createUser,
  mergeCookies,
  PASSWORD,
  postAuth,
  sessionCookie,
  sessionOf,
  signIn,
} from "../../helpers/auth.ts";

/** The User with the second factor on, a session and a trusted device. */
async function lockedOut(t: Parameters<typeof buildTestApp>[0]) {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  const user = await createUser(app);
  const first = sessionCookie(await signIn(app, { ip: "198.51.100.1" }));
  const enabled = await postAuth(
    app,
    "/two-factor/enable",
    { password: PASSWORD },
    { cookie: first },
  );
  return { app, mails, user, cookie: mergeCookies(enabled, first) };
}

t.test("switches the second factor off and ends every session", async (t) => {
  const { app, cookie, user } = await lockedOut(t);
  t.match((await signIn(app, { ip: "198.51.100.2" })).json(), { twoFactorRedirect: true });

  const result = await recoverUser(app);
  t.same(result, { sessions: 1, email: user.email, verificationSent: false });
  t.equal(await sessionOf(app, cookie), null);
  t.equal(await app.mongo.database.collection("verification").countDocuments(), 0);

  const signedIn = await signIn(app, { ip: "198.51.100.3" });
  t.equal(signedIn.statusCode, 200, "the password alone works again");
  sessionCookie(signedIn);
  t.match(
    (await auditTrail(app)).map(({ type }) => type),
    ["sign_in", "second_factor.enabled", "user.recovered"],
  );
});

t.test("moves the account to a new address, to be confirmed", async (t) => {
  const { app, mails } = await lockedOut(t);
  // A link went out just now; the new address must not wait for the limit.
  await postAuth(
    app,
    "/request-password-reset",
    { email: "janne@example.test" },
    { ip: "198.51.100.4" },
  );

  const result = await recoverUser(app, { email: " Janne@New.example " });
  t.same(result, { sessions: 1, email: "janne@new.example", verificationSent: true });
  const user = await app.mongo.database.collection("user").findOne();
  t.match(user, { email: "janne@new.example", emailVerified: false, twoFactorEnabled: false });
  t.match(mails.at(-1), { template: "verify-email", to: "janne@new.example" });
  t.equal((await signIn(app, { ip: "198.51.100.5" })).statusCode, 401, "the old address is gone");
});

t.test("refuses a bad address and an install without a User", async (t) => {
  const app = await buildTestApp(t);
  await t.rejects(recoverUser(app), /no User yet/);
  await createUser(app);
  await t.rejects(recoverUser(app, { email: "not an address" }));
  t.equal((await app.mongo.database.collection("user").findOne())!.email, "janne@example.test");
});
