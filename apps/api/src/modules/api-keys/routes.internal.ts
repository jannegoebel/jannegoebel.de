import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { ApiKeyError } from "./errors.ts";
import { ApiKeyInputSchema, ApiKeyParamsSchema, ApiKeySchema, NewApiKeySchema } from "./schemas.ts";

export const apiKeysInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/api-keys",
    {
      config: { access: "user" },
      schema: {
        operationId: "listApiKeys",
        tags: ["API keys"],
        summary: "The keys for the public API, by name; never the keys themselves",
        response: {
          200: ResultSchemaOf(z.array(ApiKeySchema)),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async () => success(await app.apiKeys.list()),
  );

  app.post(
    "/api-keys",
    {
      config: { access: "user" },
      schema: {
        operationId: "createApiKey",
        tags: ["API keys"],
        summary: "Create an API key and see it this once",
        body: ApiKeyInputSchema,
        response: {
          200: ResultSchemaOf(NewApiKeySchema),
          ...errorResponses(
            CoreError.only("unauthorized", "forbidden"),
            ApiKeyError.only("api_key_name_taken"),
          ),
        },
      },
    },
    async (request, reply) => {
      const created = await app.apiKeys.create(request.body);
      const { id, name } = created.apiKey;
      request.log.info({ consumerId: id, name }, "api_key_created");
      await app.audit.record({ type: "api_key.created", client: clientOf(request) });
      reply.header("cache-control", "no-store");
      return success(created, "api_key_created");
    },
  );

  app.delete(
    "/api-keys/:id",
    {
      config: { access: "user" },
      schema: {
        operationId: "revokeApiKey",
        tags: ["API keys"],
        summary: "Revoke an API key; it stops working at once",
        params: ApiKeyParamsSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(
            CoreError.only("unauthorized", "forbidden"),
            ApiKeyError.only("api_key_not_found"),
          ),
        },
      },
    },
    async (request) => {
      const { id, name } = await app.apiKeys.revoke(request.params.id);
      request.log.info({ consumerId: id, name }, "api_key_revoked");
      await app.audit.record({ type: "api_key.revoked", client: clientOf(request) });
      return success(null, "api_key_revoked");
    },
  );
};
