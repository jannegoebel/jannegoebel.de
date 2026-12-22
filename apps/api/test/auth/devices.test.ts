import t from "tap";
import { buildTestApp } from "../helpers/app.ts";
import {
  auditTrail,
  captureMails,
  createUser,
  DASHBOARD_ORIGIN,
  getAuth,
  mergeCookies,
  postAuth,
  signIn,
  tokenFrom,
  USER,
} from "../helpers/auth.ts";

const DEVICE_COOKIE = "jannegoebel.device";
const types = async (app: Awaited<ReturnType<typeof buildTestApp>>) =>
  (await auditTrail(app)).filter(({ outcome }) => outcome === "succeeded").map(({ type }) => type);

t.test("knows the browsers the User signed in from", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);

  // The first sign-in follows the setup: no news.
  const first = await signIn(app, { ip: "198.51.100.1" });
  const cookie = first.cookies.find(({ name }) => name === DEVICE_COOKIE)!;
  t.match(cookie, { httpOnly: true, sameSite: "Lax", path: "/", maxAge: 365 * 24 * 60 * 60 });
  t.match(cookie.value, /^[\w-]{32}$/);
  const browser = mergeCookies(first);

  // The same browser again, with its cookie renewed.
  const again = await signIn(app, { ip: "198.51.100.2", cookie: browser });
  t.equal(again.cookies.find(({ name }) => name === DEVICE_COOKIE)?.value, cookie.value);

  // Another browser, and one with a cookie it made up.
  await signIn(app, { ip: "198.51.100.3" });
  await signIn(app, { ip: "198.51.100.4", cookie: `${DEVICE_COOKIE}=../../etc` });

  t.same(await types(app), ["sign_in", "sign_in", "sign_in.new_device", "sign_in.new_device"]);
  const stored = JSON.stringify(await app.mongo.database.collection("devices").find().toArray());
  t.notMatch(stored, cookie.value, "only hashes are kept");
  t.equal(await app.mongo.database.collection("devices").countDocuments(), 3);
});

t.test("failed sign-ins set no device cookie", async (t) => {
  const app = await buildTestApp(t);
  await createUser(app);
  const failed = await signIn(app, {}, "wrong-password");
  t.notOk(failed.cookies.some(({ name }) => name === DEVICE_COOKIE));
});

t.test("a redirect after signing in carries the device cookie, too", async (t) => {
  const app = await buildTestApp(t);
  const mails = captureMails(app);
  await createUser(app);
  await signIn(app);
  await postAuth(app, "/sign-in/magic-link", { email: USER.email }, { ip: "198.51.100.20" });
  const response = await getAuth(
    app,
    `/magic-link/verify?token=${tokenFrom(mails[0], "magic-link")}&callbackURL=${DASHBOARD_ORIGIN}/`,
    { ip: "198.51.100.21" },
  );
  t.equal(response.statusCode, 302);
  t.ok(response.cookies.some(({ name }) => name === DEVICE_COOKIE));
  t.same(await types(app), ["sign_in", "link.requested", "sign_in.new_device"]);
});

t.test("devices are forgotten a year after they were last seen", async (t) => {
  const app = await buildTestApp(t);
  const indexes = await app.mongo.database.collection("devices").indexes();
  t.match(
    indexes.find(({ key }) => "lastSeenAt" in key),
    { expireAfterSeconds: 365 * 24 * 60 * 60 },
  );
});
