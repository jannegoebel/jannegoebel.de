import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { consumerErrors } from "../api-keys/plugin.ts";
import { PublicContactSchema } from "./schemas.ts";

export const contactPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/contact",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getContact",
        tags: ["Modules"],
        summary: "The contact methods in their order, with icons to draw as inline SVG",
        response: {
          200: ResultSchemaOf(PublicContactSchema),
          ...errorResponses(consumerErrors()),
        },
      },
    },
    async () => success(await app.contact.public()),
  );
};
