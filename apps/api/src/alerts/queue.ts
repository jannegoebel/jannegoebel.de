import fastifyPlugin from "fastify-plugin";
import { defineQueue } from "../infrastructure/jobs.ts";
import type { AuditEvent } from "../modules/audit/schemas.ts";

/** What can lead to an alert; the worker decides whether one goes out. */
export type AlertJob =
  | { kind: "event"; event: AuditEvent }
  | { kind: "job_failed"; queue: string; at: string }
  | { kind: "graph_secret"; expiresAt: string; at: string };

export const ALERTS_QUEUE = defineQueue<AlertJob>({
  name: "alerts",
  attempts: 5,
  retryDelayMs: 10_000,
  // One at a time, so counting and throttling in Redis see each other.
  concurrency: 1,
});

/** Changes to how the User signs in; each is worth a mail at once. */
const CHANGES = new Set<AuditEvent["type"]>([
  "sign_in.new_device",
  "password.changed",
  "password.reset",
  "second_factor.enabled",
  "second_factor.disabled",
  "google.linked",
  "google.unlinked",
]);

/** Whether an event can lead to an alert: a change that worked, or a sign-in that failed. */
export function mayAlert({ type, outcome }: Pick<AuditEvent, "type" | "outcome">) {
  return type === "sign_in" ? outcome === "failed" : outcome === "succeeded" && CHANGES.has(type);
}

declare module "fastify" {
  interface FastifyInstance {
    alerts: {
      /** Hands an audit event to the worker if it can lead to an alert. */
      consider: (event: AuditEvent) => Promise<void>;
    };
  }
}

/** The API's side of the alerts. */
export const alertsPlugin = fastifyPlugin(
  async (app) => {
    const producer = app.jobs.producer(ALERTS_QUEUE);
    app.decorate("alerts", {
      consider: async (event) => {
        if (mayAlert(event)) await producer.add({ kind: "event", event }, { id: event.id });
      },
    });
  },
  { name: "alerts", dependencies: ["jobs"] },
);
