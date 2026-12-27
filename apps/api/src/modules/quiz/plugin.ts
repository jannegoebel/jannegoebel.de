import fastifyPlugin from "fastify-plugin";
import { createTransaction } from "../../infrastructure/transaction.ts";
import { createQuizRepository } from "./repository.ts";
import { createQuizService, type QuizService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    quiz: QuizService;
  }
}

/** The questions of the quiz with their import and export; the game itself runs in the browser. */
export const quizPlugin = fastifyPlugin(
  async (app, { connect }: { connect: boolean }) => {
    const questions = createQuizRepository(app.mongo.database);
    if (connect) app.addHook("onReady", () => questions.prepare());
    app.decorate(
      "quiz",
      createQuizService({ transaction: createTransaction(app.mongo.client), questions }),
    );
  },
  { name: "quiz", dependencies: ["database"] },
);
