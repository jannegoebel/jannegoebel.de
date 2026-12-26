import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { IconQuerySchema, IconSchema, MAX_ICON_HITS } from "./schemas.ts";

export const iconsInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/icons",
    {
      config: { access: "user" },
      schema: {
        operationId: "searchIcons",
        tags: ["Icons"],
        summary: `Icons by name, title or tag: up to ${MAX_ICON_HITS} per set, set by set`,
        querystring: IconQuerySchema,
        response: {
          200: ResultSchemaOf(z.array(IconSchema)),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async (request) => success(await app.icons.search(request.query.search)),
  );
};
