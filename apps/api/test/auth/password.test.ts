import t from "tap";
import { buildTestApp } from "../helpers/app.ts";
import {
  auditTrail,
  createUser,
  PASSWORD,
  postAuth,
  sessionCookie,
  sessionOf,
  signIn,
} from "../helpers/auth.ts";

const NEW_PASSWORD = "another-long-password";

t.test("changing the password ends the other sessions, whatever the client asks", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const here = sessionCookie(await signIn(app, { ip: "198.51.100.1" }));
  const elsewhere = sessionCookie(await signIn(app, { ip: "198.51.100.2" }));

  const response = await postAuth(
    app,
    "/change-password",
    { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, revokeOtherSessions: false },
    { cookie: here },
  );
  t.equal(response.statusCode, 200);
  t.notOk("token" in response.json());

  // better-auth replaces the session it was changed from.
  t.ok(await sessionOf(app, sessionCookie(response)));
  t.equal(await sessionOf(app, elsewhere), null);
  t.equal((await signIn(app, { ip: "198.51.100.3" }, NEW_PASSWORD)).statusCode, 200);
});

t.test("a wrong current password changes nothing", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const cookie = sessionCookie(await signIn(app));

  const response = await postAuth(
    app,
    "/change-password",
    { currentPassword: "not-the-password", newPassword: NEW_PASSWORD },
    { cookie },
  );
  t.same([response.statusCode, response.json().code], [400, "INVALID_PASSWORD"]);
  t.ok(await sessionOf(app, cookie));

  const tooLong = await postAuth(
    app,
    "/change-password",
    { currentPassword: PASSWORD, newPassword: "x".repeat(129) },
    { cookie },
  );
  t.same([tooLong.statusCode, tooLong.json().code], [400, "PASSWORD_TOO_LONG"]);

  t.match(
    (await auditTrail(app)).map(({ type, outcome }) => `${type} ${outcome}`),
    ["sign_in succeeded", "password.changed failed", "password.changed failed"],
  );
});

t.test("without a session there is no password to change", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const response = await postAuth(app, "/change-password", {
    currentPassword: PASSWORD,
    newPassword: NEW_PASSWORD,
  });
  t.equal(response.statusCode, 401);
});
