import fastifyPlugin from "fastify-plugin";
import { createCollectionsRepository } from "../collections/repository.ts";
import { createPagesRepository } from "../pages/repository.ts";
import { createSlugHistoryRepository } from "../slug-history/repository.ts";
import { createWebsiteService, type WebsiteService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    website: WebsiteService;
  }
}

/** What the website reads: pages resolved for a path, and the sitemap. */
export const websitePlugin = fastifyPlugin(
  async (app, { siteUrl }: { siteUrl: string }) => {
    const database = app.mongo.database;
    app.decorate(
      "website",
      createWebsiteService({
        collections: createCollectionsRepository(database),
        pages: createPagesRepository(database),
        slugHistory: createSlugHistoryRepository(database),
        uploads: app.uploads,
        navigation: app.navigation,
        siteUrl,
      }),
    );
  },
  { name: "website", dependencies: ["database", "uploads", "navigation"] },
);
