import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { InternalStatusSchema } from "./schemas.ts";
import { checkServices } from "./service.ts";

export const systemInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/status",
    {
      config: { access: "anonymous" },
      schema: {
        operationId: "getStatus",
        tags: ["System"],
        summary: "Version, commit and whether MongoDB and Redis are reachable",
        response: { 200: ResultSchemaOf(InternalStatusSchema), ...errorResponses() },
      },
    },
    async () => success({ ...app.release, ...(await checkServices(app)) }),
  );
};
