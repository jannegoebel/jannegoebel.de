import fastifyPlugin from "fastify-plugin";
import { createTransaction } from "../../infrastructure/transaction.ts";
import { createContactRepository } from "./repository.ts";
import { type ContactService, createContactService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    contact: ContactService;
  }
}

export const contactPlugin = fastifyPlugin(
  async (app) => {
    app.decorate(
      "contact",
      createContactService({
        transaction: createTransaction(app.mongo.client),
        methods: createContactRepository(app.mongo.database),
        icons: app.icons,
      }),
    );
  },
  { name: "contact", dependencies: ["database", "icons"] },
);
