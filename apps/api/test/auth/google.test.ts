import t from "tap";
import { getGlobalDispatcher, MockAgent, setGlobalDispatcher } from "undici";
import { buildTestApp } from "../helpers/app.ts";
import {
  auditTrail,
  createUser,
  DASHBOARD_ORIGIN,
  getAuth,
  mergeCookies,
  postAuth,
  sessionCookie,
  sessionOf,
  signIn,
  USER,
} from "../helpers/auth.ts";

type App = Awaited<ReturnType<typeof buildTestApp>>;
type Teardown = Parameters<typeof buildTestApp>[0];

const GOOGLE = {
  GOOGLE_CLIENT_ID: "google-client-id",
  GOOGLE_CLIENT_SECRET: "google-client-secret",
};
const LINKED = { sub: "google-1", email: "janne.private@gmail.test", name: "Janne" };

const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Google's token endpoint, answering every code with an ID token for the given profile. */
function mockGoogle(test: Teardown) {
  const before = getGlobalDispatcher();
  const agent = new MockAgent();
  agent.disableNetConnect();
  setGlobalDispatcher(agent);
  test.teardown(async () => {
    setGlobalDispatcher(before);
    await agent.close();
  });

  let profile: object = LINKED;
  agent
    .get("https://oauth2.googleapis.com")
    .intercept({ path: "/token", method: "POST" })
    .reply(() => {
      const now = Math.floor(Date.now() / 1000);
      const claims = {
        iss: "https://accounts.google.com",
        aud: GOOGLE.GOOGLE_CLIENT_ID,
        iat: now,
        exp: now + 3600,
        email_verified: true,
        ...profile,
      };
      return {
        statusCode: 200,
        data: {
          access_token: "google-access-token",
          refresh_token: "google-refresh-token",
          id_token: `${base64url({ alg: "RS256", kid: "key" })}.${base64url(claims)}.signature`,
          expires_in: 3600,
          token_type: "Bearer",
          scope: "openid email profile",
        },
        responseOptions: { headers: { "content-type": "application/json" } },
      };
    })
    .persist();
  return { as: (next: object) => void (profile = next) };
}

let clients = 0;
const nextIp = () => `198.51.100.${++clients}`;

/** Leaves for Google from `path` and comes back with a code, as the browser does. */
async function viaGoogle(app: App, path: string, body: object, cookie = "") {
  const ip = nextIp();
  const started = await postAuth(app, path, body, { ip, ...(cookie && { cookie }) });
  if (started.statusCode !== 200) return started;
  const url = new URL(started.json().url);
  const cookies = mergeCookies(started, cookie);
  return getAuth(app, `/callback/google?code=google-code&state=${url.searchParams.get("state")}`, {
    cookie: cookies,
    ip,
  });
}

const signInWithGoogle = (app: App) =>
  viaGoogle(app, "/sign-in/social", {
    provider: "google",
    callbackURL: `${DASHBOARD_ORIGIN}/`,
    errorCallbackURL: `${DASHBOARD_ORIGIN}/sign-in`,
  });

const linkGoogle = (app: App, cookie: string) =>
  viaGoogle(
    app,
    "/link-social",
    { provider: "google", callbackURL: `${DASHBOARD_ORIGIN}/account` },
    cookie,
  );

const methods = async (app: App) =>
  (await app.inject({ url: "/internal/v1/sign-in-methods" })).json().data;

t.test("without a Google client, Google appears nowhere", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const cookie = sessionCookie(await signIn(app));
  t.same(await methods(app), { google: false });
  t.equal(
    (await app.inject({ url: "/internal/v1/me", headers: { cookie } })).json().data.google,
    null,
  );
  const started = await postAuth(app, "/sign-in/social", { provider: "google" });
  t.not(started.statusCode, 200);
});

t.test("links Google, then signs in with it, keeping none of its tokens", async (t) => {
  const app = await buildTestApp(t, { environment: GOOGLE });
  mockGoogle(t);
  const user = await createUser(app);
  const cookie = sessionCookie(await signIn(app));
  t.same(await methods(app), { google: false }, "offered once linked");

  const linked = await linkGoogle(app, cookie);
  t.same([linked.statusCode, linked.headers.location], [302, `${DASHBOARD_ORIGIN}/account`]);
  const [account] = await app.mongo.database
    .collection("account")
    .find({ providerId: "google" })
    .toArray();
  t.match(account, { accountId: LINKED.sub });
  for (const field of ["accessToken", "refreshToken", "idToken"]) t.notOk(account![field], field);
  t.same(await methods(app), { google: true });
  const me = (await app.inject({ url: "/internal/v1/me", headers: { cookie } })).json().data;
  t.match(me.google, { linkedAt: String });

  const signedIn = await signInWithGoogle(app);
  t.same([signedIn.statusCode, signedIn.headers.location], [302, `${DASHBOARD_ORIGIN}/`]);
  t.match(await sessionOf(app, sessionCookie(signedIn)), { user: { id: user.id } });

  t.match(
    (await auditTrail(app)).map(({ type, outcome, method }) => `${type} ${outcome} ${method}`),
    [
      "sign_in succeeded password",
      "google.linked succeeded null",
      "sign_in.new_device succeeded google",
    ],
  );
});

t.test("a Google account that is not linked signs in no one", async (t) => {
  const app = await buildTestApp(t, { environment: GOOGLE });
  const google = mockGoogle(t);
  await createUser(app);

  // A stranger, and someone using the User's own address: neither is linked by itself.
  for (const [profile, reason] of [
    [{ sub: "google-2", email: "stranger@gmail.test" }, "signup"],
    [{ sub: "google-3", email: USER.email }, "account_not_linked"],
  ] as const) {
    google.as(profile);
    const response = await signInWithGoogle(app);
    t.equal(response.statusCode, 302, reason);
    t.match(response.headers.location, `${DASHBOARD_ORIGIN}/sign-in?error=`);
    t.match(response.headers.location, reason);
    t.notOk(response.cookies.some(({ name, value }) => name.endsWith("session_token") && value));
  }

  t.equal(await app.mongo.database.collection("user").countDocuments(), 1);
  t.equal(
    await app.mongo.database.collection("account").countDocuments({ providerId: "google" }),
    0,
  );
  t.match(
    (await auditTrail(app)).map(({ type, outcome, method }) => `${type} ${outcome} ${method}`),
    ["sign_in failed google", "sign_in failed google"],
  );
});

t.test("unlinking Google ends signing in with it, and only Google can be unlinked", async (t) => {
  const app = await buildTestApp(t, { environment: GOOGLE });
  mockGoogle(t);
  await createUser(app);
  const cookie = sessionCookie(await signIn(app));
  await linkGoogle(app, cookie);

  const anonymous = await postAuth(app, "/unlink-account", { providerId: "google" });
  t.equal(anonymous.statusCode, 401, "only when signed in");

  // The password stays, whatever the client asks for.
  const unlinked = await postAuth(app, "/unlink-account", { providerId: "credential" }, { cookie });
  t.equal(unlinked.statusCode, 200);
  const accounts = app.mongo.database.collection("account");
  t.equal(await accounts.countDocuments({ providerId: "credential" }), 1);
  t.equal(await accounts.countDocuments({ providerId: "google" }), 0);
  t.equal((await postAuth(app, "/unlink-account", {}, { cookie })).statusCode, 400, "nothing left");

  t.same(await methods(app), { google: false });
  t.match((await signInWithGoogle(app)).headers.location, "error=");
  t.match(
    (await auditTrail(app)).map(({ type, outcome }) => `${type} ${outcome}`),
    [
      "sign_in succeeded",
      "google.linked succeeded",
      "google.unlinked failed",
      "google.unlinked succeeded",
      "google.unlinked failed",
      "sign_in failed",
    ],
  );
});

t.test("an account the server links itself is not recorded", async (t) => {
  const app = await buildTestApp(t, { environment: GOOGLE });
  const user = await createUser(app);
  const context = await app.auth.$context;
  await context.internalAdapter.linkAccount({
    userId: user.id,
    providerId: "google",
    accountId: "google-9",
  });
  t.same(await auditTrail(app), []);
});
