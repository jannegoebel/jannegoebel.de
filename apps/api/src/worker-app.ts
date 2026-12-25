import Fastify, { type FastifyBaseLogger } from "fastify";
import type { Redis } from "ioredis";
import type { MongoClient } from "mongodb";
import { pino } from "pino";
import { alertsWorkerPlugin } from "./alerts/worker.ts";
import type { Environment } from "./config/environment.ts";
import { errorHandlerPlugin } from "./errors/error-handler.ts";
import { databasePlugin } from "./infrastructure/database.ts";
import { jobsPlugin } from "./infrastructure/jobs.ts";
import { redisPlugin } from "./infrastructure/redis.ts";
import { loggerOptions, requestLoggingOptions } from "./logging/logger.ts";
import { createMailTransport, type MailTransport } from "./mail/transport.ts";
import { mailWorkerPlugin } from "./mail/worker.ts";
import { maintenanceWorkerPlugin } from "./maintenance/worker.ts";
import { HEALTH_PATH, healthRoutes } from "./modules/system/routes.health.ts";
import { uploadsWorkerPlugin } from "./modules/uploads/plugin.ts";
import { websiteWorkerPlugin } from "./modules/website/purge.ts";
import type { ImageLimits } from "./modules/uploads/variants.ts";
import { storageFromEnvironment } from "./storage/from-environment.ts";
import type { ObjectStore } from "./storage/object-store.ts";
import { storagePlugin } from "./storage/plugin.ts";

export type WorkerOptions = {
  environment: Environment;
  /** Defaults to a logger built from the environment. */
  logger?: FastifyBaseLogger;
  /** Clients the caller owns and closes, e.g. in tests. */
  mongoClient?: MongoClient;
  redis?: Redis;
  /** Prefix of the job keys in Redis; tests use their own. */
  jobPrefix?: string;
  /** Defaults to the SMTP server from the environment. */
  mailTransport?: MailTransport;
  /** Object storage; tests pass an in-memory fake. Defaults to S3 from the environment. */
  objectStore?: ObjectStore | null;
  /** Limits of uploaded images; tests make them small. */
  imageLimits?: ImageLimits;
};

/**
 * The process that runs the jobs the API queues. It shares the API's infrastructure, but its only
 * route is `/health`, on a port of its own.
 */
export async function createWorkerApplication({
  environment,
  logger = pino(loggerOptions(environment)),
  mongoClient,
  redis,
  jobPrefix,
  mailTransport = createMailTransport(environment),
  objectStore,
  imageLimits,
}: WorkerOptions) {
  const app = Fastify({
    loggerInstance: logger,
    ...requestLoggingOptions({ quietPaths: [HEALTH_PATH] }),
  });

  try {
    await app.register(errorHandlerPlugin);
    await app.register(databasePlugin, {
      url: environment.MONGO_URL,
      database: environment.MONGO_DATABASE,
      client: mongoClient,
      connect: true,
    });
    await app.register(redisPlugin, { url: environment.REDIS_URL, client: redis, connect: true });
    await app.register(jobsPlugin, { prefix: jobPrefix, connect: true });
    await app.register(storagePlugin, storageFromEnvironment(environment, objectStore));
    await app.register(mailWorkerPlugin, {
      from: environment.MAIL_FROM,
      transport: mailTransport,
    });
    await app.register(alertsWorkerPlugin, { dashboardUrl: environment.DASHBOARD_URL });
    await app.register(maintenanceWorkerPlugin, { environment });
    await app.register(uploadsWorkerPlugin, { limits: imageLimits });
    await app.register(websiteWorkerPlugin, {
      websiteUrl: environment.WEBSITE_URL,
      secret: environment.WEBSITE_PURGE_SECRET,
    });

    await app.register(healthRoutes);
  } catch (error) {
    // Closes what connected before the failure, so the process can exit.
    await app.close();
    throw error;
  }

  return app;
}
