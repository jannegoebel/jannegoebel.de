import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { consumerErrors } from "../api-keys/plugin.ts";
import { PreviewError } from "../preview/errors.ts";
import {
  ResolvedSchema,
  ResolveHeadersSchema,
  ResolveQuerySchema,
  SitemapSchema,
} from "./schemas.ts";

export const PREVIEW_TOKEN_HEADER = "x-preview-token";

export const websitePublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/resolve",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "resolvePath",
        tags: ["Website"],
        summary: "What the website shows at a path: a page in one language, a redirect or nothing",
        querystring: ResolveQuerySchema,
        headers: ResolveHeadersSchema,
        response: {
          200: ResultSchemaOf(ResolvedSchema),
          ...errorResponses(consumerErrors(), PreviewError.only("preview_token_invalid")),
        },
      },
    },
    async (request) => {
      const preview = await app.preview.verify(request.headers[PREVIEW_TOKEN_HEADER]);
      return success(await app.website.resolve({ ...request.query, preview }));
    },
  );

  app.get(
    "/sitemap",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getSitemap",
        tags: ["Website"],
        summary: "Every published path of the collections in both languages",
        response: {
          200: ResultSchemaOf(SitemapSchema),
          ...errorResponses(consumerErrors()),
        },
      },
    },
    async () => success(await app.website.sitemap()),
  );
};
