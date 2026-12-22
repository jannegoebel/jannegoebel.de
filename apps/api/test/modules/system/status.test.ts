import type { FastifyInstance } from "fastify";
import { pino } from "pino";
import t from "tap";
import { createApplication } from "../../../src/app.ts";
import { VERSION } from "../../../src/config/version.ts";
import { CHECK_TIMEOUT_MS, checkServices } from "../../../src/modules/system/service.ts";
import { consumerHeaders } from "../../helpers/api-key.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { testEnvironment } from "../../helpers/environment.ts";
import { captureLogs } from "../../helpers/log-capture.ts";

async function offlineApp() {
  const app = await createApplication({
    environment: testEnvironment({ GIT_COMMIT: "57a87fa" }),
    logger: pino({ level: "silent" }),
    connectInfrastructure: false,
  });
  t.teardown(() => app.close());
  return app;
}

t.test("internal status reports version, commit and reachable services", async (t) => {
  const app = await buildTestApp(t, { environment: { GIT_COMMIT: "dc18d40" } });
  const response = await app.inject({ url: "/internal/v1/status" });

  t.equal(response.statusCode, 200);
  t.same(response.json(), {
    ok: true,
    message: "ok",
    data: { version: VERSION, commit: "dc18d40", mongodb: "up", redis: "up" },
  });
});

t.test("without GIT_COMMIT the commit comes from git", async (t) => {
  const app = await buildTestApp(t);
  const response = await app.inject({ url: "/internal/v1/status" });

  t.match(response.json().data.commit, /^[0-9a-f]{7,40}$/);
});

t.test("internal status reports unreachable services as down", async (t) => {
  const app = await offlineApp();
  const response = await app.inject({ url: "/internal/v1/status" });

  t.equal(response.statusCode, 200);
  t.match(response.json().data, { commit: "57a87fa", mongodb: "down", redis: "down" });
});

t.test("public status reports the version only", async (t) => {
  const app = await buildTestApp(t);
  const response = await app.inject({
    url: "/public/v1/status",
    headers: await consumerHeaders(app),
  });

  t.same(response.json(), { ok: true, message: "ok", data: { version: VERSION } });
});

t.test("a hanging check counts as down after the timeout", async (t) => {
  const app = {
    mongo: { database: { command: () => new Promise(() => {}) } },
    redis: { status: "ready", ping: async () => "PONG" },
  } as unknown as FastifyInstance;

  const started = Date.now();
  t.same(await checkServices(app), { mongodb: "down", redis: "up" });
  t.ok(Date.now() - started >= CHECK_TIMEOUT_MS - 10);
});

t.test("health answers 200 while services are up, without request logs", async (t) => {
  const { lines, logger } = captureLogs();
  const app = await buildTestApp(t, { logger });
  const response = await app.inject({ url: "/health" });

  t.equal(response.statusCode, 200);
  t.same(response.json(), { ok: true, message: "healthy", data: { mongodb: "up", redis: "up" } });
  t.same(
    lines.filter((line) => line.req || line.res),
    [],
  );
});

t.test("health answers 503 while a service is down", async (t) => {
  const app = await offlineApp();
  const response = await app.inject({ url: "/health" });

  t.equal(response.statusCode, 503);
  t.same(response.json(), { ok: false, message: "service_unavailable", data: null });
});
