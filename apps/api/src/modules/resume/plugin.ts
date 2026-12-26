import fastifyPlugin from "fastify-plugin";
import { createTransaction } from "../../infrastructure/transaction.ts";
import { createResumeRepository } from "./repository.ts";
import { createResumeService, type ResumeService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    resume: ResumeService;
  }
}

export const resumePlugin = fastifyPlugin(
  async (app) => {
    app.decorate(
      "resume",
      createResumeService({
        transaction: createTransaction(app.mongo.client),
        entries: createResumeRepository(app.mongo.database),
        uploads: app.uploads,
      }),
    );
  },
  { name: "resume", dependencies: ["database", "uploads"] },
);
