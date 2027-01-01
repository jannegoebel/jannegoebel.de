import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { consumerErrors } from "../api-keys/plugin.ts";
import { PublicLandmarksSchema } from "./schemas.ts";

export const landmarksPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/landmarks",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getLandmarks",
        tags: ["Modules"],
        summary: "The places of Jannegram in both languages, newest first",
        response: {
          200: ResultSchemaOf(PublicLandmarksSchema),
          ...errorResponses(consumerErrors()),
        },
      },
    },
    async () => success(await app.landmarks.public()),
  );
};
