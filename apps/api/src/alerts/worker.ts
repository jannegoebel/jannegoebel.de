import fastifyPlugin from "fastify-plugin";
import type { Language } from "../i18n/languages.ts";
import { daysUntil } from "../mail/alert-copy.ts";
import type { Alert, AlertKind } from "../mail/messages.ts";
import { MAIL_QUEUE } from "../mail/queue.ts";
import type { AuditEvent } from "../modules/audit/schemas.ts";
import { ALERTS_QUEUE, type AlertJob } from "./queue.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** Failed sign-ins, over all IPs, that make an alert… */
export const FAILED_SIGN_INS = { count: 5, windowMs: 15 * MINUTE };
/** …at most once an hour; the same for failed jobs, per queue. */
const THROTTLE_MS = HOUR;
/** The Graph secret is announced 30 days ahead: weekly, then daily in the last week. */
const GRAPH_NOTICE_DAYS = 30;

/** What each audit event becomes when it makes an alert at once. */
const CHANGE_ALERTS: Partial<Record<AuditEvent["type"], AlertKind>> = {
  "sign_in.new_device": "new_device",
  "password.changed": "password_changed",
  "password.reset": "password_reset",
  "second_factor.enabled": "second_factor_enabled",
  "second_factor.disabled": "second_factor_disabled",
  "google.linked": "google_linked",
  "google.unlinked": "google_unlinked",
};

/** Queues the worker never alerts about: they are how alerts go out. */
const SILENT_QUEUES = new Set([MAIL_QUEUE.name, ALERTS_QUEUE.name]);

export type AlertsWorkerOptions = {
  dashboardUrl: string;
};

/** The worker's side of the alerts: decides, throttles and queues the mail. */
export const alertsWorkerPlugin = fastifyPlugin(
  async (app, { dashboardUrl }: AlertsWorkerOptions) => {
    const mail = app.jobs.producer(MAIL_QUEUE);
    const alerts = app.jobs.producer(ALERTS_QUEUE);
    const users = app.mongo.database.collection<{
      email: string;
      name: string;
      language: Language;
    }>("user");

    /** True once per period for a key; later calls within it are throttled. */
    const firstIn = async (key: string, periodMs: number) =>
      (await app.redis.set(`alerts:throttle:${key}`, "1", "PX", periodMs, "NX")) === "OK";

    /** Counts a failed sign-in and says how many there were in the window. */
    async function countFailure(event: AuditEvent) {
      const key = "alerts:failed-sign-ins";
      const at = Date.parse(event.at);
      await app.redis
        .multi()
        .zadd(key, at, event.id)
        .zremrangebyscore(key, 0, Date.now() - FAILED_SIGN_INS.windowMs)
        .pexpire(key, FAILED_SIGN_INS.windowMs)
        .exec();
      return app.redis.zcard(key);
    }

    async function decide(job: AlertJob): Promise<Alert | null> {
      if (job.kind === "job_failed") {
        const { queue, at } = job;
        return (await firstIn(`job-failed:${queue}`, THROTTLE_MS))
          ? { kind: "job_failed", at, queue }
          : null;
      }
      if (job.kind === "graph_secret") {
        const days = daysUntil(job.expiresAt);
        if (days > GRAPH_NOTICE_DAYS) return null;
        // A little less than the period, so the daily job is never just too early.
        const period = (days > 7 ? 7 * DAY : DAY) - HOUR;
        return (await firstIn("graph-secret", period))
          ? { kind: "graph_secret_expiring", at: job.at, expiresAt: job.expiresAt }
          : null;
      }

      const { event } = job;
      const client = { at: event.at, device: event.device, network: event.network };
      const change = CHANGE_ALERTS[event.type];
      if (change) {
        return {
          kind: change,
          ...client,
          ...(change === "new_device" && { method: event.method }),
        };
      }
      const count = await countFailure(event);
      if (count < FAILED_SIGN_INS.count || !(await firstIn("failed-sign-ins", THROTTLE_MS))) {
        return null;
      }
      return { kind: "failed_sign_ins", ...client, count };
    }

    app.jobs.worker(ALERTS_QUEUE, async (job) => {
      const alert = await decide(job);
      if (!alert) return;
      const user = await users.findOne();
      if (!user) return void app.log.warn({ kind: alert.kind }, "alert_without_user");
      await mail.add({
        to: user.email,
        name: user.name,
        language: user.language,
        template: "alert",
        alert,
        accountUrl: `${dashboardUrl}/account`,
      });
      app.log.info({ kind: alert.kind }, "alert_queued");
    });

    // A job that failed for good, in any other queue, is worth a mail.
    app.jobs.onFailure(async (queue) => {
      if (SILENT_QUEUES.has(queue)) return;
      await alerts.add({ kind: "job_failed", queue, at: new Date().toISOString() });
    });
  },
  { name: "alerts-worker", dependencies: ["jobs", "database", "redis"] },
);
