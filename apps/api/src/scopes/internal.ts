import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { accessDeclarationPlugin } from "../http/access.ts";
import { documentationPlugin } from "../http/documentation.ts";
import { devInternalRoutes } from "../modules/dev/routes.internal.ts";
import { accountInternalRoutes } from "../modules/account/routes.internal.ts";
import { apiKeysInternalRoutes } from "../modules/api-keys/routes.internal.ts";
import { auditInternalRoutes } from "../modules/audit/routes.internal.ts";
import { collectionsInternalRoutes } from "../modules/collections/routes.internal.ts";
import { contactInternalRoutes } from "../modules/contact/routes.internal.ts";
import { iconsInternalRoutes } from "../modules/icons/routes.internal.ts";
import { landmarksInternalRoutes } from "../modules/landmarks/routes.internal.ts";
import { legalPagesInternalRoutes } from "../modules/legal-pages/routes.internal.ts";
import { locationsInternalRoutes } from "../modules/locations/routes.internal.ts";
import { navigationInternalRoutes } from "../modules/navigation/routes.internal.ts";
import { pagesInternalRoutes } from "../modules/pages/routes.internal.ts";
import { previewInternalRoutes } from "../modules/preview/routes.internal.ts";
import { profileImagesInternalRoutes } from "../modules/profile-images/routes.internal.ts";
import { quizInternalRoutes } from "../modules/quiz/routes.internal.ts";
import { resumeInternalRoutes } from "../modules/resume/routes.internal.ts";
import { setupInternalRoutes } from "../modules/setup/routes.internal.ts";
import { systemInternalRoutes } from "../modules/system/routes.internal.ts";
import { uploadsInternalRoutes } from "../modules/uploads/routes.internal.ts";

export const INTERNAL_PREFIX = "/internal";

/** The dashboard's API, under `/internal/v1`. */
export const internalScope: FastifyPluginAsyncZod<{ devRoutes: boolean }> = async (
  app,
  { devRoutes },
) => {
  await app.register(documentationPlugin, {
    title: "jannegoebel.de Internal API",
    description: "Content and settings for the dashboard. Answers only the dashboard's origin.",
    tags: [
      { name: "Account", description: "The signed-in User's profile and sessions" },
      { name: "API keys", description: "Keys of the servers that read the public API" },
      { name: "Audit", description: "What happened to the account and its content" },
      {
        name: "Collections",
        description: "Entries of the navigation with editable pages: singletons and multitons",
      },
      { name: "Contact", description: "The links of the contact page and their order" },
      { name: "Dev", description: "What the /dev pages show; not in production" },
      { name: "Icons", description: "Icons from Simple Icons and Lucide, to choose from" },
      { name: "Landmarks", description: "The places of Jannegram with their images" },
      { name: "Legal pages", description: "Imprint and privacy policy with all their versions" },
      { name: "Locations", description: "Search for places and addresses" },
      { name: "Navigation", description: "Order and visibility of module tabs and collections" },
      { name: "Pages", description: "Drafts, publishing and versions of the collections' pages" },
      { name: "Preview", description: "Links that show the website with its drafts" },
      {
        name: "Profile images",
        description: "Pictures the contact page and the sidebar pick one of",
      },
      { name: "Quiz", description: "The questions of the quiz, with import and export" },
      { name: "Resume", description: "Education, profession and hobbies on the timelines" },
      { name: "Setup", description: "The first setup of a fresh installation" },
      { name: "System", description: "Version, commit and service status" },
      { name: "Templates", description: "Block layouts new subpages of a multiton start with" },
      { name: "Uploads", description: "Images on their way to storage and their variants" },
    ],
  });
  await app.register(accessDeclarationPlugin);

  await app.register(
    async (v1) => {
      if (devRoutes) await v1.register(devInternalRoutes);
      await v1.register(accountInternalRoutes);
      await v1.register(apiKeysInternalRoutes);
      await v1.register(auditInternalRoutes);
      await v1.register(collectionsInternalRoutes);
      await v1.register(contactInternalRoutes);
      await v1.register(iconsInternalRoutes);
      await v1.register(landmarksInternalRoutes);
      await v1.register(legalPagesInternalRoutes);
      await v1.register(locationsInternalRoutes);
      await v1.register(navigationInternalRoutes);
      await v1.register(pagesInternalRoutes);
      await v1.register(previewInternalRoutes);
      await v1.register(profileImagesInternalRoutes);
      await v1.register(quizInternalRoutes);
      await v1.register(resumeInternalRoutes);
      await v1.register(setupInternalRoutes);
      await v1.register(systemInternalRoutes);
      await v1.register(uploadsInternalRoutes);
    },
    { prefix: "/v1" },
  );
};
