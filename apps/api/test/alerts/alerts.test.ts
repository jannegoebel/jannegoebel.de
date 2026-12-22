import { Queue } from "bullmq";
import Fastify from "fastify";
import { Redis } from "ioredis";
import t from "tap";
import { mayAlert } from "../../src/alerts/queue.ts";
import { alertsWorkerPlugin } from "../../src/alerts/worker.ts";
import type { GraphEnvironment } from "../../src/config/environment.ts";
import { databasePlugin } from "../../src/infrastructure/database.ts";
import { defineQueue, jobsPlugin, PermanentJobError } from "../../src/infrastructure/jobs.ts";
import { redisPlugin } from "../../src/infrastructure/redis.ts";
import { loggerOptions } from "../../src/logging/logger.ts";
import { DAILY, NIGHTLY } from "../../src/maintenance/worker.ts";
import type { AuditRecord } from "../../src/modules/audit/service.ts";
import { FIREFOX } from "../helpers/auth.ts";
import { TEST_REDIS_URL } from "../helpers/environment.ts";
import { eventually } from "../helpers/eventually.ts";
import { captureLogs } from "../helpers/log-capture.ts";
import { settled, type Stack, type StackOptions, startStack } from "../helpers/stack.ts";

const client = { ip: "198.51.100.77", userAgent: FIREFOX };
const DAY = 24 * 60 * 60 * 1000;

type Teardown = { teardown: (fn: () => unknown) => void };
type Setup = Stack & { record: (event: Omit<AuditRecord, "client">) => Promise<void> };

/** The stack, and a way to write to its audit log as a browser would. */
async function setUp(test: Teardown, options: StackOptions = {}): Promise<Setup> {
  const stack = await startStack(test, options);
  return { ...stack, record: (event) => stack.api.audit.record({ ...event, client }) };
}

/**
 * A worker with the alerts and a queue whose jobs always fail. A failure is reported by the
 * process whose worker saw it.
 */
async function failingWorker(
  test: Teardown,
  setup: Setup,
  name: string,
  { failingListener = false } = {},
) {
  const { lines, logger } = captureLogs(
    loggerOptions({ NODE_ENV: "production", LOG_LEVEL: "info" }),
  );
  const app = Fastify({ loggerInstance: logger });
  await app.register(databasePlugin, {
    url: setup.replicaSet.getUri(),
    database: setup.environment.MONGO_DATABASE,
    client: setup.mongoClient,
    connect: true,
  });
  const redis = new Redis(TEST_REDIS_URL, { keyPrefix: setup.keyPrefix, lazyConnect: true });
  await app.register(redisPlugin, { url: TEST_REDIS_URL, client: redis, connect: true });
  await app.register(jobsPlugin, { prefix: setup.jobPrefix, connect: true });
  await app.register(alertsWorkerPlugin, { dashboardUrl: "http://127.0.0.1:5110" });
  const queue = defineQueue<{ n: number }>({ name, attempts: 1, retryDelayMs: 1, concurrency: 1 });
  app.jobs.worker(queue, async () => {
    throw new PermanentJobError("probe_failed");
  });
  if (failingListener) {
    app.jobs.onFailure(async () => {
      throw new Error("redis gone");
    });
  }
  const producer = app.jobs.producer(queue);
  test.teardown(async () => {
    await app.close();
    redis.disconnect();
  });
  await app.ready();
  return { add: (n: number) => producer.add({ n }), lines };
}

t.test("decides which events can alert", async (t) => {
  t.ok(mayAlert({ type: "sign_in", outcome: "failed" }));
  t.notOk(mayAlert({ type: "sign_in", outcome: "succeeded" }));
  t.ok(mayAlert({ type: "sign_in.new_device", outcome: "succeeded" }));
  t.ok(mayAlert({ type: "password.changed", outcome: "succeeded" }));
  t.notOk(mayAlert({ type: "password.changed", outcome: "failed" }));
  t.notOk(mayAlert({ type: "sign_out", outcome: "succeeded" }));
  t.notOk(mayAlert({ type: "link.requested", outcome: "failed" }));
});

t.test("a new device is reported at once, with what is known about it", async (t) => {
  const { mail, record } = await setUp(t);
  await record({ type: "sign_in.new_device", method: "magic_link" });
  await eventually(() => mail.sent.length === 1);

  const [sent] = mail.sent;
  t.match(sent, {
    to: "janne@example.test",
    subject: "Sign-in from a new device",
    text: /Device: Firefox on macOS\nNetwork: 198\.51\.100\.0\/24\nMethod: Magic link/,
    html: 'href="http://127.0.0.1:5110/account"',
  });
  t.notMatch(sent!.text, "198.51.100.77", "only the shortened network");
});

t.test("each change to signing in is reported at once", async (t) => {
  const { mail, record } = await setUp(t);
  const changes = [
    "password.changed",
    "password.reset",
    "second_factor.enabled",
    "second_factor.disabled",
    "google.linked",
    "google.unlinked",
  ] as const;
  for (const type of changes) await record({ type });
  // Nothing for what did not work or changes nothing.
  await record({ type: "password.changed", outcome: "failed" });
  await record({ type: "sign_in" });
  await record({ type: "sign_out" });
  await eventually(() => mail.sent.length === changes.length);

  t.same(mail.sent.map(({ subject }) => subject).sort(), [
    "Code by email switched off",
    "Code by email switched on",
    "Google linked",
    "Google unlinked",
    "Password changed",
    "Password reset",
  ]);
});

t.test("five failed sign-ins in 15 minutes, from any IPs, make one alert an hour", async (t) => {
  const { mail, record, jobPrefix, api } = await setUp(t);
  for (let index = 0; index < 4; index++) {
    await api.audit.record({
      type: "sign_in",
      outcome: "failed",
      method: "password",
      client: { ip: `203.0.113.${index}`, userAgent: FIREFOX },
    });
  }
  await settled(jobPrefix);
  t.equal(mail.sent.length, 0, "four are not enough");

  await record({ type: "sign_in", outcome: "failed", method: "google" });
  await eventually(() => mail.sent.length === 1);
  t.match(mail.sent[0], { subject: "5 failed sign-ins", text: /Network: 198\.51\.100\.0\/24/ });

  for (let index = 0; index < 3; index++) {
    await record({ type: "sign_in", outcome: "failed", method: "password" });
  }
  await settled(jobPrefix);
  t.equal(mail.sent.length, 1, "no second alert within the hour");
});

t.test("failures older than 15 minutes do not count", async (t) => {
  const { mail, jobPrefix, producers } = await setUp(t);
  const failure = (id: string, at: Date) =>
    producers.alerts.add({
      kind: "event",
      event: {
        id,
        at: at.toISOString(),
        type: "sign_in",
        outcome: "failed",
        method: "password",
        device: null,
        network: null,
      },
    });
  const old = new Date(Date.now() - 16 * 60_000);
  for (let index = 0; index < 4; index++) await failure(`old-${index}`, old);
  await failure("now", new Date());
  await settled(jobPrefix);
  t.equal(mail.sent.length, 0);
});

t.test("a job that fails for good is reported once an hour per queue", async (t) => {
  const setup = await setUp(t);
  const probe = await failingWorker(t, setup, "probe");
  await probe.add(1);
  await probe.add(2);
  await eventually(() => setup.mail.sent.length === 1);
  await settled(setup.jobPrefix);
  t.match(setup.mail.sent, [{ subject: "A background job failed", text: /Queue: probe/ }]);
  t.notMatch(setup.mail.sent[0]!.html, "/account", "no account button");

  // Another queue has its own hour.
  const other = await failingWorker(t, setup, "other");
  await other.add(1);
  await eventually(() => setup.mail.sent.length === 2);
});

t.test("a failed mail is only logged; an alert about it would fail the same way", async (t) => {
  const setup = await setUp(t, { worker: false });
  const probe = await failingWorker(t, setup, "mail");
  await probe.add(1);
  await eventually(() => probe.lines.some((line) => line.msg === "job_failed"));
  await settled(setup.jobPrefix);
  t.notOk(probe.lines.some((line) => line.msg === "alert_queued"));
});

t.test("a failure listener that fails is logged", async (t) => {
  const setup = await setUp(t);
  const probe = await failingWorker(t, setup, "probe", { failingListener: true });
  await probe.add(1);
  await eventually(() => probe.lines.some((line) => line.msg === "job_failure_not_reported"));
  t.match(
    probe.lines.find((line) => line.msg === "job_failure_not_reported"),
    { queue: "probe", err: { message: "redis gone" } },
  );
});

t.test("without a User, alerts go nowhere", async (t) => {
  const { record, logged, jobPrefix, mail } = await setUp(t, { user: false });
  await record({ type: "password.changed" });
  await eventually(() => logged("alert_without_user").length === 1);
  await settled(jobPrefix);
  t.same(mail.sent, []);
});

t.test("the Graph secret is announced from 30 days ahead", async (t) => {
  const expiring = (days: number): Partial<GraphEnvironment> => ({
    MAIL_TRANSPORT: "graph",
    GRAPH_TENANT_ID: "11111111-1111-4111-8111-111111111111",
    GRAPH_CLIENT_ID: "22222222-2222-4222-8222-222222222222",
    GRAPH_CLIENT_SECRET: "secret",
    GRAPH_SECRET_EXPIRES_AT: new Date(Date.now() + days * DAY).toISOString().slice(0, 10),
  });
  const check = async (setup: Setup) => {
    await setup.producers.maintenance.add({ task: "graph-secret" });
    await settled(setup.jobPrefix, "maintenance");
    await settled(setup.jobPrefix);
  };
  const nextIn = (setup: Setup) => setup.worker!.redis.pttl("alerts:throttle:graph-secret");

  const far = await setUp(t, { environment: expiring(45) });
  await check(far);
  t.same(far.mail.sent, [], "too early");

  const weeks = await setUp(t, { environment: expiring(20) });
  await check(weeks);
  await check(weeks);
  await eventually(() => weeks.mail.sent.length === 1);
  t.match(weeks.mail.sent[0], {
    subject: "Access for sending mail expires",
    text: /expires in \d+ days/,
  });
  t.ok((await nextIn(weeks)) > 6 * DAY, "again in a week");

  const days = await setUp(t, { environment: expiring(3) });
  await check(days);
  await eventually(() => days.mail.sent.length === 1);
  const ttl = await nextIn(days);
  t.ok(ttl > 22 * 60 * 60 * 1000 && ttl < DAY, "again tomorrow");

  const smtp = await setUp(t);
  await check(smtp);
  t.same(smtp.mail.sent, [], "SMTP has no secret that runs out");
});

t.test("the worker schedules the daily check", async (t) => {
  const { jobPrefix } = await setUp(t);
  const connection = new Redis(TEST_REDIS_URL);
  const queue = new Queue("maintenance", { connection, prefix: jobPrefix });
  t.teardown(async () => {
    await queue.close();
    await connection.quit();
  });
  const schedulers = await queue.getJobSchedulers();
  t.match(
    schedulers.sort((a, b) => a.key.localeCompare(b.key)),
    [
      { key: "graph-secret", pattern: DAILY, tz: "Europe/Berlin" },
      { key: "uploads-cleanup", pattern: NIGHTLY, tz: "Europe/Berlin" },
    ],
  );
});
