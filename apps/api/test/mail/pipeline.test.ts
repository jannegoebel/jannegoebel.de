import { randomUUID } from "node:crypto";
import { access } from "node:fs/promises";
import { Redis } from "ioredis";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { pino } from "pino";
import t from "tap";
import { createApplication } from "../../src/app.ts";
import { loggerOptions } from "../../src/logging/logger.ts";
import { MailDeliveryError } from "../../src/mail/delivery-error.ts";
import type { MailMessage } from "../../src/mail/messages.ts";
import { MAIL_QUEUE } from "../../src/mail/queue.ts";
import { createWorkerApplication } from "../../src/worker-app.ts";
import { TEST_REDIS_URL, testEnvironment } from "../helpers/environment.ts";
import { eventually } from "../helpers/eventually.ts";
import { captureLogs } from "../helpers/log-capture.ts";
import { type FakeMailOptions, fakeMailTransport, smtpError } from "../helpers/mail.ts";

const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
t.teardown(() => replicaSet.stop());

const message: MailMessage = {
  to: "janne@example.com",
  language: "de",
  name: "Janne Göbel",
  template: "sign-in-code",
  code: "482915",
};

/** The API and the worker as in production, with a transport that records. */
async function setUp(test: { teardown: (fn: () => unknown) => void }, options?: FakeMailOptions) {
  const mail = fakeMailTransport(options);
  const { lines, logger } = captureLogs(
    loggerOptions({ NODE_ENV: "production", LOG_LEVEL: "info" }),
  );
  const environment = testEnvironment({
    MONGO_URL: replicaSet.getUri(),
    REDIS_URL: TEST_REDIS_URL,
  });
  const jobPrefix = `test:${randomUUID()}`;
  const api = await createApplication({ environment, logger, jobPrefix });
  const worker = await createWorkerApplication({
    environment,
    logger,
    jobPrefix,
    mailTransport: mail.transport,
  });
  await worker.ready();

  // As `api.mail.send`, but without the pause between attempts.
  const impatient = api.jobs.producer({ ...MAIL_QUEUE, retryDelayMs: 1 });

  const redis = new Redis(TEST_REDIS_URL);
  /** Everything Redis holds for these queues, as one text. */
  const stored = async () => {
    const keys = await redis.keys(`${jobPrefix}:*`);
    const jobs = keys.filter((key) => /:\d+$/.test(key));
    return JSON.stringify(await Promise.all(jobs.map((key) => redis.hgetall(key))));
  };
  test.teardown(async () => {
    await api.close();
    await worker.close();
    const keys = await redis.keys(`${jobPrefix}:*`);
    if (keys.length > 0) await redis.unlink(...keys);
    await redis.quit();
  });
  const logged = (msg: string) => lines.filter((line) => line.msg === msg);
  return { api, impatient, worker, mail, lines, logged, stored };
}

t.test("the API queues a mail, the worker sends it", async (t) => {
  const { api, worker, mail, logged, stored } = await setUp(t);
  await api.mail.send(message);
  await eventually(() => logged("mail_sent").length === 1);

  t.match(mail.sent, [
    {
      from: { name: "jannegoebel.de", address: "info@example.test" },
      to: "janne@example.com",
      subject: "482915 ist dein Code",
      html: "482915",
      text: "482915",
      headers: { "Auto-Submitted": "auto-generated" },
      attachments: [{ cid: "logo" }],
    },
  ]);
  await t.resolves(access(mail.sent[0]!.attachments[0]!.path), "the logo exists");
  t.match(logged("mail_sent"), [{ template: "sign-in-code", language: "de" }]);
  await eventually(async () => (await stored()) === "[]");

  await worker.close();
  t.ok(mail.closed());
});

t.test("tries again when a delivery fails, and keeps the recipient private", async (t) => {
  const { impatient, mail, lines, logged, stored } = await setUp(t, { failures: 2 });
  await impatient.add(message);
  await eventually(() => logged("mail_sent").length === 1);

  t.equal(mail.attempts(), 3);
  t.match(logged("job_retrying"), [
    { queue: "mail", err: { message: "mail_delivery_failed", code: "EENVELOPE", status: 450 } },
    { queue: "mail", attemptsMade: 2 },
  ]);
  t.notMatch(JSON.stringify(lines), /janne@example\.com|482915|Göbel/);
  await eventually(async () => (await stored()) === "[]");
});

t.test("gives up after the last attempt and keeps nothing", async (t) => {
  const { impatient, mail, lines, logged, stored } = await setUp(t, { failures: 99 });
  await impatient.add(message);
  await eventually(() => logged("job_failed").length === 1);

  t.equal(mail.attempts(), 6);
  t.notMatch(JSON.stringify(lines), /janne@example\.com|482915|Göbel/);
  await eventually(async () => (await stored()) === "[]");
});

t.test("does not repeat a delivery the server refused for good", async (t) => {
  const { impatient, mail, lines, logged } = await setUp(t, {
    failures: 99,
    failWith: smtpError(550),
  });
  await impatient.add(message);
  await eventually(() => logged("job_failed").length === 1);

  t.equal(mail.attempts(), 1);
  t.match(logged("job_failed"), [{ cause: { code: "EENVELOPE", status: 550 } }]);
  t.notMatch(JSON.stringify(lines), /janne@example\.com|482915|Göbel/);
});

t.test("waits as long as the server asks for", async (t) => {
  const { impatient, logged } = await setUp(t, {
    failures: 1,
    failWith: () => new MailDeliveryError({ status: 429, temporary: true, retryAfterMs: 400 }),
  });
  await impatient.add(message);
  await eventually(() => logged("mail_sent").length === 1);

  t.match(logged("job_retrying"), [{ cause: { status: 429 } }]);
  const waited = logged("mail_sent")[0]!.time - logged("job_retrying")[0]!.time;
  t.ok(waited >= 380, `waited ${waited} ms`);
});

t.test("does not retry a mail that cannot be rendered", async (t) => {
  const { api, mail, lines, logged } = await setUp(t);
  await api.mail.send({ ...message, template: "newsletter" } as unknown as MailMessage);
  await eventually(() => logged("job_failed").length === 1);

  t.equal(mail.attempts(), 0);
  t.match(logged("job_failed"), [
    { attemptsMade: 1, err: { message: /mail_render_failed/ }, cause: { type: "TypeError" } },
  ]);
  t.notMatch(JSON.stringify(lines), /janne@example\.com|482915|Göbel/);
});

t.test("cannot send without infrastructure", async (t) => {
  const app = await createApplication({
    environment: testEnvironment(),
    logger: pino({ level: "silent" }),
    connectInfrastructure: false,
  });
  t.teardown(() => app.close());
  await t.rejects(app.mail.send(message), /without infrastructure/);
});
