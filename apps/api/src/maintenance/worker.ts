import fastifyPlugin from "fastify-plugin";
import { ALERTS_QUEUE } from "../alerts/queue.ts";
import type { Environment } from "../config/environment.ts";
import { defineQueue } from "../infrastructure/jobs.ts";

export type MaintenanceTask = "graph-secret";

export const MAINTENANCE_QUEUE = defineQueue<{ task: MaintenanceTask }>({
  name: "maintenance",
  attempts: 3,
  retryDelayMs: 60_000,
  concurrency: 1,
});

/** Daily, in the morning, Berlin time. */
export const DAILY = "0 8 * * *";

/** Recurring work of the worker; today, watching the Graph secret run out. */
export const maintenanceWorkerPlugin = fastifyPlugin(
  async (app, { environment }: { environment: Environment }) => {
    const maintenance = app.jobs.producer(MAINTENANCE_QUEUE);
    const alerts = app.jobs.producer(ALERTS_QUEUE);

    app.jobs.worker(MAINTENANCE_QUEUE, async ({ task }) => {
      // The only task so far; only Graph has a secret that runs out.
      if (task !== "graph-secret" || environment.MAIL_TRANSPORT !== "graph") return;
      await alerts.add({
        kind: "graph_secret",
        expiresAt: environment.GRAPH_SECRET_EXPIRES_AT,
        at: new Date().toISOString(),
      });
    });

    // Every start sets the schedule again; the same id keeps it to one.
    app.addHook("onReady", async () => {
      await maintenance.schedule("graph-secret", DAILY, { task: "graph-secret" });
    });
  },
  { name: "maintenance-worker", dependencies: ["jobs"] },
);
