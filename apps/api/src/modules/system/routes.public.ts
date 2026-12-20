import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { PublicStatusSchema } from "./schemas.ts";

export const systemPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/status",
    {
      // Becomes `consumer` with the API keys in phase 3.
      config: { access: "anonymous" },
      schema: {
        operationId: "getStatus",
        tags: ["System"],
        summary: "Running platform version",
        response: { 200: ResultSchemaOf(PublicStatusSchema), ...errorResponses() },
      },
    },
    async () => success({ version: app.release.version }),
  );
};
