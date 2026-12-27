import fastifyPlugin from "fastify-plugin";
import { loadIcons } from "./catalog.ts";
import { createIconsService, type IconsService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    icons: IconsService;
  }
}

/** The icons contact methods can have. */
export const iconsPlugin = fastifyPlugin(
  async (app) => {
    app.decorate("icons", createIconsService(loadIcons));
  },
  { name: "icons" },
);
