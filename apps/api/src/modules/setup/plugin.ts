import fastifyPlugin from "fastify-plugin";
import { createSetupService, type SetupService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    setup: SetupService;
  }
}

export const setupPlugin = fastifyPlugin(
  async (app, { connect }: { connect: boolean }) => {
    const setup = createSetupService({
      database: app.mongo.database,
      auth: app.auth,
      log: app.log,
    });
    app.decorate("setup", setup);
    // Every start of the API prints a fresh code while setup is open.
    if (connect) app.addHook("onReady", async () => void (await setup.prepareCode()));
  },
  { name: "setup", dependencies: ["database", "auth"] },
);
