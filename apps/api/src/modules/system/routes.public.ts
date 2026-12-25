import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { consumerErrors } from "../api-keys/plugin.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { PublicStatusSchema } from "./schemas.ts";

export const systemPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/status",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getStatus",
        tags: ["System"],
        summary: "Running platform version",
        response: { 200: ResultSchemaOf(PublicStatusSchema), ...errorResponses(consumerErrors()) },
      },
    },
    async () => success({ version: app.release.version }),
  );
};
