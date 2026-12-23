import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { NavigationError } from "./errors.ts";
import { NavigationInputSchema, NavigationSchema } from "./schemas.ts";

export const navigationInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/navigation",
    {
      config: { access: "user" },
      schema: {
        operationId: "getNavigation",
        tags: ["Navigation"],
        summary: "Module tabs and collections in their order, with their visibility",
        response: {
          200: ResultSchemaOf(NavigationSchema),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async () => success(await app.navigation.get()),
  );

  app.put(
    "/navigation",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "setNavigation",
        tags: ["Navigation"],
        summary: "Set the order and visibility of every entry",
        body: NavigationInputSchema,
        response: {
          200: ResultSchemaOf(NavigationSchema),
          ...errorResponses(
            CoreError.only("unauthorized", "forbidden"),
            NavigationError.definitions,
          ),
        },
      },
    },
    async (request) => {
      const navigation = await app.navigation.set(request.body);
      await app.audit.record({ type: "navigation.updated", client: clientOf(request) });
      return success(navigation, "navigation_updated");
    },
  );
};
