import fastifyPlugin from "fastify-plugin";
import {
  createPagesRepository,
  createTemplatesRepository,
  createVersionsRepository,
} from "../pages/repository.ts";
import { createSlugHistoryRepository } from "../slug-history/repository.ts";
import { createCollectionsRepository } from "./repository.ts";
import { type CollectionsService, createCollectionsService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    collections: CollectionsService;
  }
}

/** Collections with their settings, and for now the page store they need (pages: A4). */
export const collectionsPlugin = fastifyPlugin(
  async (app, { connect }: { connect: boolean }) => {
    const database = app.mongo.database;
    const collections = createCollectionsRepository(database);
    const pages = createPagesRepository(database);
    const versions = createVersionsRepository(database);
    const templates = createTemplatesRepository(database);
    const slugHistory = createSlugHistoryRepository(database);
    if (connect) {
      app.addHook("onReady", async () => {
        await collections.prepare();
        await pages.prepare();
        await versions.prepare();
        await templates.prepare();
        await slugHistory.prepare();
      });
    }
    app.decorate(
      "collections",
      createCollectionsService({
        client: app.mongo.client,
        collections,
        pages,
        versions,
        templates,
        slugHistory,
        uploads: app.uploads,
      }),
    );
  },
  { name: "collections", dependencies: ["database", "uploads"] },
);
