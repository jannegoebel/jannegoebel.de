import fastifyPlugin from "fastify-plugin";
import { createTransaction } from "../../infrastructure/transaction.ts";
import { createLegalPagesRepository, createLegalVersionsRepository } from "./repository.ts";
import { createLegalPagesService, type LegalPagesService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    legalPages: LegalPagesService;
  }
}

/** Imprint and privacy policy with their versions. */
export const legalPagesPlugin = fastifyPlugin(
  async (app, { connect, siteUrl }: { connect: boolean; siteUrl: string }) => {
    const pages = createLegalPagesRepository(app.mongo.database);
    const versions = createLegalVersionsRepository(app.mongo.database);
    if (connect) {
      app.addHook("onReady", async () => {
        await pages.prepare();
        await versions.prepare();
      });
    }
    app.decorate(
      "legalPages",
      createLegalPagesService({
        transaction: createTransaction(app.mongo.client),
        pages,
        versions,
        siteUrl,
      }),
    );
  },
  { name: "legal-pages", dependencies: ["database"] },
);
