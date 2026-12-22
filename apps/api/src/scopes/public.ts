import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { accessDeclarationPlugin } from "../http/access.ts";
import { documentationPlugin } from "../http/documentation.ts";
import { devPublicRoutes } from "../modules/dev/routes.public.ts";
import { systemPublicRoutes } from "../modules/system/routes.public.ts";

export const PUBLIC_PREFIX = "/public";

/** Read-only published content for Consumers such as the website, under `/public/v1`. */
export const publicScope: FastifyPluginAsyncZod<{ devRoutes: boolean }> = async (
  app,
  { devRoutes },
) => {
  await app.register(documentationPlugin, {
    title: "jannegoebel.de Public API",
    description:
      "Published content for Consumers such as the website. Call it from your server; it sends " +
      "no CORS headers.",
    tags: [
      { name: "Dev", description: "What the /dev pages show; not in production" },
      { name: "System", description: "Version" },
    ],
  });
  await app.register(accessDeclarationPlugin);

  await app.register(
    async (v1) => {
      if (devRoutes) await v1.register(devPublicRoutes);
      await v1.register(systemPublicRoutes);
    },
    { prefix: "/v1" },
  );
};
