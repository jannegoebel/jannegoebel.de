import fastifyPlugin from "fastify-plugin";
import { createTransaction } from "../../infrastructure/transaction.ts";
import { createLandmarksRepository } from "./repository.ts";
import { createLandmarksService, type LandmarksService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    landmarks: LandmarksService;
  }
}

export const landmarksPlugin = fastifyPlugin(
  async (app) => {
    app.decorate(
      "landmarks",
      createLandmarksService({
        transaction: createTransaction(app.mongo.client),
        landmarks: createLandmarksRepository(app.mongo.database),
        uploads: app.uploads,
      }),
    );
  },
  { name: "landmarks", dependencies: ["database", "uploads"] },
);
