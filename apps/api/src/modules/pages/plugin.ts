import fastifyPlugin from "fastify-plugin";
import { createCollectionsRepository } from "../collections/repository.ts";
import { createSlugHistoryRepository } from "../slug-history/repository.ts";
import {
  createPagesRepository,
  createTemplatesRepository,
  createVersionsRepository,
} from "./repository.ts";
import { createPagesService, type PagesService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    pages: PagesService;
  }
}

/** Drafts, publishing, versions and templates; the indexes come with the collections plugin. */
export const pagesPlugin = fastifyPlugin(
  async (app) => {
    const database = app.mongo.database;
    app.decorate(
      "pages",
      createPagesService({
        client: app.mongo.client,
        pages: createPagesRepository(database),
        versions: createVersionsRepository(database),
        templates: createTemplatesRepository(database),
        collections: createCollectionsRepository(database),
        slugHistory: createSlugHistoryRepository(database),
        uploads: app.uploads,
      }),
    );
  },
  { name: "pages", dependencies: ["database", "uploads", "collections"] },
);
