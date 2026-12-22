import fastifyPlugin from "fastify-plugin";
import { ALERTS_QUEUE } from "../alerts/queue.ts";
import type { Environment } from "../config/environment.ts";
import { defineQueue } from "../infrastructure/jobs.ts";

export type MaintenanceTask = "graph-secret" | "uploads-cleanup";

export const MAINTENANCE_QUEUE = defineQueue<{ task: MaintenanceTask }>({
  name: "maintenance",
  attempts: 3,
  retryDelayMs: 60_000,
  concurrency: 1,
});

/** Daily, in the morning, Berlin time. */
export const DAILY = "0 8 * * *";
/** Daily, at night, Berlin time. */
export const NIGHTLY = "30 3 * * *";

/** A daily task missed for longer than this, e.g. while the worker was down, runs at the start. */
const CATCH_UP_AFTER_MS = 25 * 60 * 60 * 1000;
const lastRunKey = (task: MaintenanceTask) => `maintenance:last-run:${task}`;

type Task = { pattern: string; run: () => Promise<void> };

declare module "fastify" {
  interface FastifyInstance {
    maintenance: {
      /** Runs `run` by the cron pattern, once across all workers; call it before the start. */
      register: (task: MaintenanceTask, pattern: string, run: () => Promise<void>) => void;
    };
  }
}

/** Recurring work of the worker, such as watching the Graph secret run out or cleaning up. */
export const maintenanceWorkerPlugin = fastifyPlugin(
  async (app, { environment }: { environment: Environment }) => {
    const maintenance = app.jobs.producer(MAINTENANCE_QUEUE);
    const alerts = app.jobs.producer(ALERTS_QUEUE);
    const tasks = new Map<MaintenanceTask, Task>();

    app.decorate("maintenance", {
      register: (task, pattern, run) => void tasks.set(task, { pattern, run }),
    });

    app.jobs.worker(MAINTENANCE_QUEUE, async ({ task }) => {
      const registered = tasks.get(task);
      if (!registered) return void app.log.warn({ task }, "maintenance_task_unknown");
      await registered.run();
      await app.redis.set(lastRunKey(task), Date.now().toString());
    });

    // Only Graph has a secret that runs out.
    app.maintenance.register("graph-secret", DAILY, async () => {
      if (environment.MAIL_TRANSPORT !== "graph") return;
      await alerts.add({
        kind: "graph_secret",
        expiresAt: environment.GRAPH_SECRET_EXPIRES_AT,
        at: new Date().toISOString(),
      });
    });

    // Every start sets the schedules again; the same id keeps each to one.
    app.addHook("onReady", async () => {
      for (const [task, { pattern }] of tasks) {
        await maintenance.schedule(task, pattern, { task });
        const lastRun = Number(await app.redis.get(lastRunKey(task)));
        if (Date.now() - lastRun > CATCH_UP_AFTER_MS) {
          // One catch-up across all workers that start at the same time.
          await maintenance.add({ task }, { id: `${task}-catch-up` });
        }
      }
    });
  },
  { name: "maintenance-worker", dependencies: ["jobs", "redis"] },
);
