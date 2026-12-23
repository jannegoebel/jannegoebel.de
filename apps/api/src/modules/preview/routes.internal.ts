import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { PreviewTokenInputSchema, PreviewTokenSchema } from "./schemas.ts";

export const previewInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/preview-tokens",
    {
      config: { access: "user" },
      schema: {
        operationId: "createPreviewToken",
        tags: ["Preview"],
        summary: "A link that shows the website with every draft for an hour",
        body: PreviewTokenInputSchema,
        response: {
          200: ResultSchemaOf(PreviewTokenSchema),
          ...errorResponses(CoreError.only("unauthorized", "forbidden")),
        },
      },
    },
    async (request) => success(await app.preview.create(request.body)),
  );
};
