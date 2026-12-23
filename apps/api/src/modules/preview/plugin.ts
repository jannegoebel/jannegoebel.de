import fastifyPlugin from "fastify-plugin";
import { createPreviewService, type PreviewService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    preview: PreviewService;
  }
}

export const previewPlugin = fastifyPlugin(
  async (app, { websiteUrl }: { websiteUrl: string }) => {
    app.decorate("preview", createPreviewService({ redis: app.redis, websiteUrl }));
  },
  { name: "preview", dependencies: ["redis"] },
);
