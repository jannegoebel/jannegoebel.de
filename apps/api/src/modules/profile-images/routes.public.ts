import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { consumerErrors } from "../api-keys/plugin.ts";
import { PublicProfileImagesSchema } from "./schemas.ts";

export const profileImagesPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/profile-images",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getProfileImages",
        tags: ["Modules"],
        summary: "The profile images the contact page picks one of",
        response: {
          200: ResultSchemaOf(PublicProfileImagesSchema),
          ...errorResponses(consumerErrors()),
        },
      },
    },
    async () => success(await app.profileImages.public()),
  );
};
