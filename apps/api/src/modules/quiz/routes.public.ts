import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { consumerErrors } from "../api-keys/plugin.ts";
import { PublicQuizQuestionsSchema } from "./schemas.ts";

export const quizPublicRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/quiz/questions",
    {
      config: { access: "consumer" },
      schema: {
        operationId: "getQuizQuestions",
        tags: ["Modules"],
        summary: "Every question of the quiz in both languages, with its right answer",
        response: {
          200: ResultSchemaOf(PublicQuizQuestionsSchema),
          ...errorResponses(consumerErrors()),
        },
      },
    },
    async () => success(await app.quiz.public()),
  );
};
