import fastifyPlugin from "fastify-plugin";
import { CoreError } from "../../errors/core-errors.ts";
import { createRateLimiter } from "../../infrastructure/rate-limit.ts";
import { ApiKeyError } from "./errors.ts";
import { createApiKeysRepository } from "./repository.ts";
import { type ApiKeysService, createApiKeysService } from "./service.ts";

export const API_KEY_HEADER = "x-api-key";

/** Requests per key and minute: the website with a short cache needs a fraction of it. */
export const API_KEY_LIMIT = { window: 60, max: 600 };

/** The name of the key the e2e API sets up from `E2E_API_KEY`. */
export const E2E_KEY_NAME = "e2e";

/** What every `consumer` route can answer besides its own errors. */
export const consumerErrors = () => ({
  ...ApiKeyError.only("api_key_invalid"),
  ...CoreError.only("rate_limited"),
});

declare module "fastify" {
  interface FastifyInstance {
    apiKeys: ApiKeysService;
  }
}

export type ApiKeysOptions = {
  connect: boolean;
  /** `E2E_API_KEY`: a key set up at every start, only where the dev routes are on. */
  e2eKey?: string;
};

/**
 * Makes the API keys service available and enforces `access: "consumer"`. The hook runs for every
 * route of the app, so no scope can forget it.
 */
export const apiKeysPlugin = fastifyPlugin(
  async (app, { connect, e2eKey }: ApiKeysOptions) => {
    const repository = createApiKeysRepository(app.mongo.database);
    const limiter = createRateLimiter(app.redis, "rate-limit:api-key");
    app.decorate("apiKeys", createApiKeysService(repository));
    if (connect) {
      app.addHook("onReady", async () => {
        await repository.createIndexes();
        if (e2eKey) await app.apiKeys.ensure(E2E_KEY_NAME, e2eKey);
      });
    }

    app.addHook("onRequest", async (request, reply) => {
      if (request.routeOptions.config.access !== "consumer") return;

      const apiKey = await app.apiKeys.authenticate(request.headers[API_KEY_HEADER]);
      const id = apiKey._id.toHexString();
      // Both: Fastify logs "request completed" through the reply's logger.
      request.log = reply.log = request.log.child({ consumerId: id });

      const { allowed, retryAfter } = await limiter.consume(id, API_KEY_LIMIT);
      if (!allowed) {
        throw CoreError("rate_limited", { headers: { "retry-after": String(retryAfter) } });
      }
      await app.apiKeys.touch(apiKey);
    });
  },
  { name: "api-keys", dependencies: ["database", "redis"] },
);
