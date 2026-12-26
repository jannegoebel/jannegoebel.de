import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { consumerErrors } from "../api-keys/plugin.ts";
import { PublicResumeSchema } from "./schemas.ts";

export const resumePublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/resume",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getResume",
        tags: ["Modules"],
        summary: "Education, profession and hobbies in both languages, newest first",
        response: {
          200: ResultSchemaOf(PublicResumeSchema),
          ...errorResponses(consumerErrors()),
        },
      },
    },
    async () => success(await app.resume.public()),
  );
};
