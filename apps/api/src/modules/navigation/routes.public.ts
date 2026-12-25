import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { consumerErrors } from "../api-keys/plugin.ts";
import { PublicNavigationSchema } from "./schemas.ts";

export const navigationPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/navigation",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getNavigation",
        tags: ["Navigation"],
        summary: "The visible entries of the navigation with their paths in both languages",
        response: {
          200: ResultSchemaOf(PublicNavigationSchema),
          ...errorResponses(consumerErrors()),
        },
      },
    },
    async () => success(await app.navigation.public()),
  );
};
