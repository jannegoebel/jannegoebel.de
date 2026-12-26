import fastifyPlugin from "fastify-plugin";
import { createTransaction } from "../../infrastructure/transaction.ts";
import { createProfileImagesRepository } from "./repository.ts";
import { createProfileImagesService, type ProfileImagesService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    profileImages: ProfileImagesService;
  }
}

export const profileImagesPlugin = fastifyPlugin(
  async (app) => {
    app.decorate(
      "profileImages",
      createProfileImagesService({
        transaction: createTransaction(app.mongo.client),
        images: createProfileImagesRepository(app.mongo.database),
        uploads: app.uploads,
      }),
    );
  },
  { name: "profile-images", dependencies: ["database", "uploads"] },
);
