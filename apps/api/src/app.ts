import Fastify, { type FastifyBaseLogger } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import type { Redis } from "ioredis";
import type { MongoClient } from "mongodb";
import { pino } from "pino";
import type { Environment } from "./config/environment.ts";
import { errorHandlerPlugin } from "./errors/error-handler.ts";
import { corsPlugin } from "./http/cors.ts";
import { databasePlugin } from "./infrastructure/database.ts";
import { redisPlugin } from "./infrastructure/redis.ts";
import { loggerOptions, requestLoggingOptions } from "./logging/logger.ts";
import { requestIdPlugin } from "./logging/request-id.ts";

/** Everything under this path is the public API (every version and its docs): no CORS. */
const PUBLIC_PATH = "/public";

export type ApplicationOptions = {
  environment: Environment;
  /** Defaults to a logger built from the environment. */
  logger?: FastifyBaseLogger;
  /** Clients the caller owns and closes, e.g. in tests. */
  mongoClient?: MongoClient;
  redis?: Redis;
  /** `false` builds the app without connecting, e.g. to export the OpenAPI documents. */
  connectInfrastructure?: boolean;
};

export async function createApplication({
  environment,
  logger = pino(loggerOptions(environment)),
  mongoClient,
  redis,
  connectInfrastructure = true,
}: ApplicationOptions) {
  const app = Fastify({
    loggerInstance: logger,
    ...requestLoggingOptions(),
    trustProxy: environment.TRUST_PROXY,
    // Uploads go straight to the bucket later, so JSON bodies stay small.
    bodyLimit: 1024 * 1024,
    routerOptions: { ignoreTrailingSlash: true },
  }).withTypeProvider<ZodTypeProvider>();

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  try {
    await app.register(errorHandlerPlugin);
    await app.register(requestIdPlugin);
    await app.register(corsPlugin, {
      dashboardUrl: environment.DASHBOARD_URL,
      exceptPrefix: PUBLIC_PATH,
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
  } catch (error) {
    // Closes what connected before the failure, so the process can exit.
    await app.close();
    throw error;
  }

  return app;
}

export type Application = Awaited<ReturnType<typeof createApplication>>;
