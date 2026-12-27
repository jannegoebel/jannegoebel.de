import fastifyPlugin from "fastify-plugin";
import { createCollectionsRepository } from "../collections/repository.ts";
import { createNavigationRepository } from "./repository.ts";
import { createNavigationService, type NavigationService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    navigation: NavigationService;
  }
}

export const navigationPlugin = fastifyPlugin(
  async (app) => {
    app.decorate(
      "navigation",
      createNavigationService({
        client: app.mongo.client,
        navigation: createNavigationRepository(app.mongo.database),
        collections: createCollectionsRepository(app.mongo.database),
        legalPages: app.legalPages,
      }),
    );
  },
  { name: "navigation", dependencies: ["database", "collections", "legal-pages"] },
);
