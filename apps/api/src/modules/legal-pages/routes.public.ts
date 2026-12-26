import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { consumerErrors } from "../api-keys/plugin.ts";
import { LegalPageError } from "./errors.ts";
import { LegalPageParamsSchema, PublicLegalPageSchema } from "./schemas.ts";

export const legalPagesPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/legal-pages/:key",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getLegalPage",
        tags: ["Modules"],
        summary: "The last version of a legal text as HTML, with the day it is as of",
        params: LegalPageParamsSchema,
        response: {
          200: ResultSchemaOf(PublicLegalPageSchema),
          ...errorResponses(consumerErrors(), LegalPageError.only("legal_page_not_found")),
        },
      },
    },
    async (request) => success(await app.legalPages.public(request.params.key)),
  );
};
