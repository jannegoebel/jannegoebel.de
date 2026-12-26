import { Queue } from "bullmq";
import Fastify from "fastify";
import fastifyPlugin from "fastify-plugin";
import { Redis } from "ioredis";
import { createServer, type IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import t from "tap";
import { PermanentJobError } from "../../../src/infrastructure/jobs.ts";
import { loggerOptions } from "../../../src/logging/logger.ts";
import {
  PURGE_DEBOUNCE_MS,
  purgeSignature,
  purgeWebsite,
  WEBSITE_QUEUE,
  websitePurgePlugin,
} from "../../../src/modules/website/purge.ts";
import { DASHBOARD_ORIGIN, sessionCookie, signIn } from "../../helpers/auth.ts";
import { TEST_REDIS_URL } from "../../helpers/environment.ts";
import { eventually } from "../../helpers/eventually.ts";
import { captureLogs } from "../../helpers/log-capture.ts";
import { startStack } from "../../helpers/stack.ts";

type Test = Parameters<typeof startStack>[0];
const SECRET = "test-purge-secret-that-is-long-enough";
const both = (de: string, en = de) => ({ de, en });

/** A website that records its purge calls and answers with `status`. */
async function fakeWebsite(test: Test, status = 204) {
  const calls: { method?: string; url?: string; headers: IncomingHttpHeaders }[] = [];
  const server = createServer((request, response) => {
    calls.push({ method: request.method, url: request.url, headers: request.headers });
    response.statusCode = status;
    response.end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  test.teardown(() => new Promise((resolve) => server.close(resolve)));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { url, calls, setStatus: (next: number) => (status = next) };
}

t.test("the worker's call is a POST signed with the secret and the time", async (t) => {
  const website = await fakeWebsite(t);
  await purgeWebsite({ websiteUrl: website.url, secret: SECRET }, 1_800_000_000_000);
  const [call] = website.calls;
  t.match(call, { method: "POST", url: "/purge" });
  t.equal(call!.headers["x-purge-timestamp"], "1800000000000");
  t.equal(call!.headers["x-purge-signature"], purgeSignature(SECRET, "1800000000000"));
  t.match(purgeSignature(SECRET, "1"), /^[0-9a-f]{64}$/);
});

t.test("a refusal is final, an outage or a limit is tried again", async (t) => {
  const website = await fakeWebsite(t);
  const options = { websiteUrl: website.url, secret: SECRET };
  for (const status of [401, 404]) {
    website.setStatus(status);
    const error = await purgeWebsite(options).catch((caught: unknown) => caught);
    t.ok(error instanceof PermanentJobError, `${status} is final`);
    t.match(error, { message: `website_purge_failed status=${status}` });
  }
  for (const status of [429, 500, 503]) {
    website.setStatus(status);
    const error = await purgeWebsite(options).catch((caught: unknown) => caught);
    t.notOk(error instanceof PermanentJobError, `${status} is tried again`);
    t.match(error, { message: `website_purge_failed status=${status}` });
  }
  await t.rejects(purgeWebsite({ websiteUrl: "http://127.0.0.1:1", secret: SECRET }), {
    message: "website_unreachable",
  });
});

t.test("changes queue one purge after the last of them; reads and refusals none", async (t) => {
  const stack = await startStack(t, { worker: false });
  const cookie = sessionCookie(await signIn(stack.api));
  const call = (method: "GET" | "POST" | "PATCH" | "PUT", url: string, payload?: object) =>
    stack.api.inject({
      method,
      url: `/internal/v1${url}`,
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      ...(payload && { payload }),
    });
  const connection = new Redis(TEST_REDIS_URL);
  const queue = new Queue(WEBSITE_QUEUE.name, { connection, prefix: stack.jobPrefix });
  t.teardown(async () => {
    await queue.close();
    await connection.quit();
  });
  const jobs = () => queue.getJobs(["waiting", "delayed", "active"]);

  const created = await call("POST", "/collections", {
    type: "multiton",
    label: both("Projekte", "Projects"),
    slug: both("projekte", "projects"),
  });
  const { id } = created.json().data;
  await call("GET", `/collections/${id}`);
  t.equal((await call("PATCH", `/collections/${id}`, { slug: both("en") })).statusCode, 409);
  t.equal(
    (await call("POST", "/pages/0123456789abcdef01234567/publish", { revision: 0 })).statusCode,
    404,
  );
  t.same(await jobs(), [], "a hidden new collection, a read and refusals change nothing");

  await call("PATCH", `/collections/${id}`, { visible: true });
  const page = (await call("POST", `/collections/${id}/pages`, { title: both("Seite") })).json()
    .data;
  await call("POST", `/pages/${page.id}/publish`, { revision: 0 });
  await call("POST", `/pages/${page.id}/unpublish`);
  const queued = await jobs();
  t.equal(queued.length, 1, "three changes, one purge");
  t.equal(await queued[0]!.getState(), "delayed");
  t.ok(queued[0]!.opts.delay! >= PURGE_DEBOUNCE_MS);
});

t.test("a purge that cannot be queued does not fail the change", async (t) => {
  const { lines, logger } = captureLogs(
    loggerOptions({ NODE_ENV: "production", LOG_LEVEL: "warn" }),
  );
  const app = Fastify({ loggerInstance: logger });
  t.teardown(() => app.close());
  await app.register(
    fastifyPlugin(
      async (instance) => {
        instance.decorate("jobs", {
          producer: () => ({
            add: async () => {
              throw new Error("redis_down");
            },
            schedule: async () => {},
          }),
          worker: () => {},
          onFailure: () => {},
        });
      },
      { name: "jobs" },
    ),
  );
  await app.register(websitePurgePlugin);
  app.post("/change", { config: { purgesWebsite: true } }, async () => ({ ok: true }));
  t.equal((await app.inject({ method: "POST", url: "/change" })).statusCode, 200);
  t.match(
    lines.filter((line) => line.msg === "website_purge_not_queued"),
    [{ err: { message: "redis_down" } }],
    "logged, not thrown",
  );
});

t.test("the worker empties the website once after three quick changes", async (t) => {
  const website = await fakeWebsite(t);
  const stack = await startStack(t, {
    environment: { WEBSITE_URL: website.url, WEBSITE_PURGE_SECRET: SECRET },
  });
  const cookie = sessionCookie(await signIn(stack.api));
  const navigation = async (visible: boolean) => {
    const current = (
      await stack.api.inject({
        url: "/internal/v1/navigation",
        headers: { cookie, origin: DASHBOARD_ORIGIN },
      })
    ).json().data;
    const entries = current.entries.map((entry: { kind: string; key: string }) => ({
      kind: entry.kind,
      key: entry.key,
      visible,
    }));
    const response = await stack.api.inject({
      method: "PUT",
      url: "/internal/v1/navigation",
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      payload: { entries },
    });
    t.equal(response.statusCode, 200);
  };
  await navigation(false);
  await navigation(true);
  await navigation(false);

  await eventually(() => website.calls.length === 1, 10_000);
  await eventually(() => stack.logged("website_purged").length === 1);
  await new Promise((resolve) => setTimeout(resolve, PURGE_DEBOUNCE_MS + 500));
  t.equal(website.calls.length, 1, "and not again");
  const timestamp = website.calls[0]!.headers["x-purge-timestamp"] as string;
  t.equal(website.calls[0]!.headers["x-purge-signature"], purgeSignature(SECRET, timestamp));
});
