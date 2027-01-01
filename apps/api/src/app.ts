import Fastify, { type FastifyBaseLogger } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type { Redis } from "ioredis";
import type { MongoClient } from "mongodb";
import { pino } from "pino";
import { alertsPlugin } from "./alerts/queue.ts";
import { AUTH_BASE_PATH } from "./auth/auth.ts";
import { authPlugin } from "./auth/plugin.ts";
import { authRoutes } from "./auth/routes.ts";
import { authenticateBySession } from "./auth/session.ts";
import { devRoutesEnabled, type Environment } from "./config/environment.ts";
import { resolveCommit, VERSION } from "./config/version.ts";
import { errorHandlerPlugin } from "./errors/error-handler.ts";
import { accessEnforcementPlugin } from "./http/access.ts";
import { corsPlugin } from "./http/cors.ts";
import { databasePlugin } from "./infrastructure/database.ts";
import { jobsPlugin } from "./infrastructure/jobs.ts";
import { redisPlugin } from "./infrastructure/redis.ts";
import { loggerOptions, requestLoggingOptions } from "./logging/logger.ts";
import { requestIdPlugin } from "./logging/request-id.ts";
import { mailPlugin } from "./mail/queue.ts";
import { apiKeysPlugin } from "./modules/api-keys/plugin.ts";
import { auditPlugin } from "./modules/audit/plugin.ts";
import { collectionsPlugin } from "./modules/collections/plugin.ts";
import { contactPlugin } from "./modules/contact/plugin.ts";
import { iconsPlugin } from "./modules/icons/plugin.ts";
import { landmarksPlugin } from "./modules/landmarks/plugin.ts";
import { legalPagesPlugin } from "./modules/legal-pages/plugin.ts";
import { locationsPlugin } from "./modules/locations/plugin.ts";
import { navigationPlugin } from "./modules/navigation/plugin.ts";
import { pagesPlugin } from "./modules/pages/plugin.ts";
import { previewPlugin } from "./modules/preview/plugin.ts";
import { profileImagesPlugin } from "./modules/profile-images/plugin.ts";
import { quizPlugin } from "./modules/quiz/plugin.ts";
import { resumePlugin } from "./modules/resume/plugin.ts";
import { setupPlugin } from "./modules/setup/plugin.ts";
import { uploadsPlugin } from "./modules/uploads/plugin.ts";
import { websitePlugin } from "./modules/website/plugin.ts";
import { websitePurgePlugin } from "./modules/website/purge.ts";
import type { ImageLimits } from "./modules/uploads/variants.ts";
import { storageFromEnvironment } from "./storage/from-environment.ts";
import type { ObjectStore } from "./storage/object-store.ts";
import { storagePlugin } from "./storage/plugin.ts";
import { HEALTH_PATH, healthRoutes } from "./modules/system/routes.health.ts";
import { INTERNAL_PREFIX, internalScope } from "./scopes/internal.ts";
import { PUBLIC_PREFIX, publicScope } from "./scopes/public.ts";

declare module "fastify" {
  interface FastifyInstance {
    /** What is running: the platform version and the commit, if known. */
    release: { version: string; commit: string | null };
  }
}

export type ApplicationOptions = {
  environment: Environment;
  /** Defaults to a logger built from the environment. */
  logger?: FastifyBaseLogger;
  /** Clients the caller owns and closes, e.g. in tests. */
  mongoClient?: MongoClient;
  redis?: Redis;
  /** Prefix of the job keys in Redis; tests use their own. */
  jobPrefix?: string;
  /** Object storage; tests pass an in-memory fake. Defaults to S3 from the environment. */
  objectStore?: ObjectStore | null;
  /** Limits of uploaded images; tests make them small. */
  imageLimits?: ImageLimits;
  /** `false` builds the app without connecting, e.g. to export the OpenAPI documents. */
  connectInfrastructure?: boolean;
};

export async function createApplication({
  environment,
  logger = pino(loggerOptions(environment)),
  mongoClient,
  redis,
  jobPrefix,
  objectStore,
  imageLimits,
  connectInfrastructure = true,
}: ApplicationOptions) {
  const app = Fastify({
    loggerInstance: logger,
    ...requestLoggingOptions({ quietPaths: [HEALTH_PATH] }),
    trustProxy: environment.TRUST_PROXY,
    // Uploads go straight to the bucket, so JSON bodies stay small.
    bodyLimit: 1024 * 1024,
    routerOptions: { ignoreTrailingSlash: true },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.decorate("release", { version: VERSION, commit: resolveCommit(environment.GIT_COMMIT) });

  try {
    await app.register(errorHandlerPlugin);
    await app.register(requestIdPlugin);
    await app.register(corsPlugin, {
      dashboardUrl: environment.DASHBOARD_URL,
      // The whole public scope, every version and its docs: no CORS.
      exceptPrefix: PUBLIC_PREFIX,
    });
    await app.register(databasePlugin, {
      url: environment.MONGO_URL,
      database: environment.MONGO_DATABASE,
      client: mongoClient,
      connect: connectInfrastructure,
    });
    await app.register(redisPlugin, {
      url: environment.REDIS_URL,
      client: redis,
      connect: connectInfrastructure,
    });
    await app.register(jobsPlugin, { prefix: jobPrefix, connect: connectInfrastructure });
    await app.register(storagePlugin, storageFromEnvironment(environment, objectStore));
    await app.register(uploadsPlugin, { limits: imageLimits, connect: connectInfrastructure });
    await app.register(mailPlugin);
    await app.register(alertsPlugin);
    await app.register(auditPlugin, {
      connect: connectInfrastructure,
      onRecorded: (event) => app.alerts.consider(event),
    });
    await app.register(authPlugin, { environment, connect: connectInfrastructure });
    await app.register(setupPlugin, { connect: connectInfrastructure });
    await app.register(apiKeysPlugin, {
      connect: connectInfrastructure,
      e2eKey: environment.E2E_API_KEY,
    });
    await app.register(collectionsPlugin, { connect: connectInfrastructure });
    await app.register(legalPagesPlugin, {
      connect: connectInfrastructure,
      siteUrl: environment.WEBSITE_URL,
    });
    await app.register(navigationPlugin);
    await app.register(pagesPlugin);
    await app.register(iconsPlugin);
    await app.register(contactPlugin);
    await app.register(resumePlugin);
    await app.register(profileImagesPlugin);
    await app.register(landmarksPlugin);
    await app.register(locationsPlugin, { photonUrl: environment.PHOTON_URL });
    await app.register(quizPlugin, { connect: connectInfrastructure });
    await app.register(previewPlugin, { websiteUrl: environment.WEBSITE_URL });
    await app.register(websitePlugin, { siteUrl: environment.WEBSITE_URL });
    await app.register(websitePurgePlugin);
    await app.register(accessEnforcementPlugin, {
      authenticate: authenticateBySession(app),
      dashboardOrigin: new URL(environment.DASHBOARD_URL).origin,
    });

    await app.register(healthRoutes);
    await app.register(authRoutes, { prefix: AUTH_BASE_PATH, serverUrl: environment.SERVER_URL });
    const devRoutes = devRoutesEnabled(environment);
    await app.register(internalScope, { prefix: INTERNAL_PREFIX, devRoutes });
    await app.register(publicScope, { prefix: PUBLIC_PREFIX, devRoutes });
  } catch (error) {
    // Closes what connected before the failure, so the process can exit.
    await app.close();
    throw error;
  }

  return app;
}

export type Application = Awaited<ReturnType<typeof createApplication>>;
