import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { accessDeclarationPlugin } from "../http/access.ts";
import { documentationPlugin } from "../http/documentation.ts";
import { API_KEY_HEADER } from "../modules/api-keys/plugin.ts";
import { devPublicRoutes } from "../modules/dev/routes.public.ts";
import { contactPublicRoutes } from "../modules/contact/routes.public.ts";
import { landmarksPublicRoutes } from "../modules/landmarks/routes.public.ts";
import { legalPagesPublicRoutes } from "../modules/legal-pages/routes.public.ts";
import { navigationPublicRoutes } from "../modules/navigation/routes.public.ts";
import { profileImagesPublicRoutes } from "../modules/profile-images/routes.public.ts";
import { quizPublicRoutes } from "../modules/quiz/routes.public.ts";
import { resumePublicRoutes } from "../modules/resume/routes.public.ts";
import { systemPublicRoutes } from "../modules/system/routes.public.ts";
import { websitePublicRoutes } from "../modules/website/routes.public.ts";

export const PUBLIC_PREFIX = "/public";

/** Read-only published content for Consumers such as the website, under `/public/v1`. */
export const publicScope: FastifyPluginAsyncZod<{ devRoutes: boolean }> = async (
  app,
  { devRoutes },
) => {
  await app.register(documentationPlugin, {
    title: "jannegoebel.de Public API",
    description:
      "Published content for Consumers such as the website. Call it from your server with an API " +
      "key in `x-api-key`; it sends no CORS headers.",
    tags: [
      { name: "Dev", description: "What the /dev pages show; not in production" },
      { name: "Modules", description: "What the modules show, in both languages" },
      { name: "Navigation", description: "The entries of the website's navigation" },
      { name: "System", description: "Version" },
      { name: "Website", description: "Pages resolved for a path, and the sitemap" },
    ],
    apiKeyHeader: API_KEY_HEADER,
  });
  await app.register(accessDeclarationPlugin);

  await app.register(
    async (v1) => {
      if (devRoutes) await v1.register(devPublicRoutes);
      await v1.register(contactPublicRoutes);
      await v1.register(landmarksPublicRoutes);
      await v1.register(legalPagesPublicRoutes);
      await v1.register(navigationPublicRoutes);
      await v1.register(profileImagesPublicRoutes);
      await v1.register(quizPublicRoutes);
      await v1.register(resumePublicRoutes);
      await v1.register(systemPublicRoutes);
      await v1.register(websitePublicRoutes);
    },
    { prefix: "/v1" },
  );
};
