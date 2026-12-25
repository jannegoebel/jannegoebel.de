import { ObjectId } from "mongodb";
import t from "tap";
import { ACTIVITY_INTERVAL_MS } from "../../src/auth/session.ts";
import { renderOpenApiDocuments } from "../../src/http/openapi.ts";
import { loggerOptions } from "../../src/logging/logger.ts";
import { consumerHeaders } from "../helpers/api-key.ts";
import { buildTestApp } from "../helpers/app.ts";
import { DASHBOARD_ORIGIN, SESSION_COOKIE, signedIn } from "../helpers/auth.ts";
import { captureLogs } from "../helpers/log-capture.ts";

type Operation = { "x-access": string };
const METHODS = ["get", "post", "put", "patch", "delete"] as const;

t.test("every documented route answers anonymous, consumer and user as declared", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const consumer = await consumerHeaders(app);
  const documents = await renderOpenApiDocuments(app);

  for (const [name, content] of Object.entries(documents)) {
    const paths: Record<string, Record<string, Operation>> = JSON.parse(content).paths;
    for (const [path, item] of Object.entries(paths)) {
      for (const method of METHODS.filter((each) => item[each])) {
        const access = item[method]!["x-access"];
        const request = (headers: Record<string, string>) =>
          app.inject({
            method: method.toUpperCase() as Uppercase<typeof method>,
            url: path.replaceAll(/\{\w+\}/g, new ObjectId().toHexString()),
            headers: { origin: DASHBOARD_ORIGIN, ...headers },
            ...(method !== "get" && method !== "delete" && { payload: {} }),
          });
        const route = `${name}: ${method.toUpperCase()} ${path} (${access})`;

        const anonymous = await request({});
        if (access === "user") {
          t.same([anonymous.statusCode, anonymous.json().message], [401, "unauthorized"], route);
        } else if (access === "consumer") {
          t.same([anonymous.statusCode, anonymous.json().message], [401, "api_key_invalid"], route);
          const withKey = await request(consumer);
          t.not(withKey.statusCode, 401, `${route} with an API key`);
          const withSession = await request({ cookie });
          t.equal(withSession.statusCode, 401, `${route}: a session is no API key`);
        } else {
          t.not(anonymous.statusCode, 401, route);
        }
        if (access === "user") {
          const user = await request({ cookie });
          t.notOk([401, 403].includes(user.statusCode), `${route} with a session`);
        }
      }
    }
  }
});

t.test("changes need the dashboard's origin, reading does not", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const patch = (headers: Record<string, string>) =>
    app.inject({ method: "PATCH", url: "/internal/v1/me", headers, payload: { name: "Mallory" } });

  const foreign: Record<string, string>[] = [
    { cookie },
    { cookie, origin: "http://127.0.0.1:4310" },
  ];
  for (const headers of foreign) {
    const response = await patch(headers);
    t.same([response.statusCode, response.json().message], [403, "forbidden"]);
  }
  t.equal((await patch({ cookie, origin: DASHBOARD_ORIGIN })).statusCode, 200);
  t.equal((await app.inject({ url: "/internal/v1/me", headers: { cookie } })).statusCode, 200);

  // Who is not signed in learns nothing about the origin rule.
  const anonymous = await patch({ origin: "http://127.0.0.1:4310" });
  t.equal(anonymous.statusCode, 401);
});

t.test("every log line of a signed-in request names the User", async (t) => {
  const { lines, logger } = captureLogs(
    loggerOptions({ NODE_ENV: "production", LOG_LEVEL: "info" }),
  );
  const app = await buildTestApp(t, { logger });
  const { userId, cookie } = await signedIn(app);
  lines.length = 0;

  const response = await app.inject({ url: "/internal/v1/me", headers: { cookie } });
  const requestId = response.headers["x-request-id"];
  const ofRequest = lines.filter((line) => line.requestId === requestId);
  t.match(ofRequest.at(-1), { msg: "request completed", userId });
});

t.test("notes the last activity every five minutes at most", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const sessions = app.mongo.database.collection("session");
  const lastActive = async () => (await sessions.findOne())!.lastActiveAt as Date;
  const me = () => app.inject({ url: "/internal/v1/me", headers: { cookie } });

  const first = await lastActive();
  await me();
  t.same(await lastActive(), first, "a request right after signing in writes nothing");

  const longAgo = new Date(Date.now() - ACTIVITY_INTERVAL_MS);
  await sessions.updateOne({}, { $set: { lastActiveAt: longAgo } });
  await me();
  t.ok((await lastActive()) > longAgo, "written again");
});

t.test("a renewed session cookie goes back to the browser", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const day = 24 * 60 * 60 * 1000;

  const fresh = await app.inject({ url: "/internal/v1/me", headers: { cookie } });
  t.notOk(fresh.headers["set-cookie"], "nothing to renew yet");

  // Signed in two days ago: better-auth renews once a day.
  await app.mongo.database
    .collection("session")
    .updateOne({}, { $set: { expiresAt: new Date(Date.now() + 28 * day) } });
  const renewed = await app.inject({ url: "/internal/v1/me", headers: { cookie } });
  t.equal(renewed.statusCode, 200);
  t.match(renewed.cookies, [{ name: SESSION_COOKIE, maxAge: 30 * 24 * 60 * 60, httpOnly: true }]);
});
