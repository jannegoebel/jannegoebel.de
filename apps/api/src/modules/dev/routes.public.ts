import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { consumerErrors } from "../api-keys/plugin.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { DEV_IMAGE_REF, PublicDevImageSchema } from "./schemas.ts";

/** What the website's `/dev` pages need; not registered in production. */
export const devPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/dev/image",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getDevImage",
        tags: ["Dev"],
        summary: "The image of the dev pages, not in production",
        response: {
          200: ResultSchemaOf(PublicDevImageSchema),
          ...errorResponses(consumerErrors()),
        },
      },
    },
    async () => {
      const [image] = await app.uploads.imagesOf(DEV_IMAGE_REF);
      if (!image) return success({ image: null });
      const { id: _id, ...publicImage } = image;
      return success({ image: publicImage });
    },
  );
};
