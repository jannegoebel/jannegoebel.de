import cors from "@fastify/cors";
import type { FastifyRequest } from "fastify";
import fastifyPlugin from "fastify-plugin";
import { REQUEST_ID_HEADER } from "../logging/logger.ts";

export type CorsOptions = {
  dashboardUrl: string;
  /** Routes under this path get no CORS headers at all. */
  exceptPrefix: string;
};

/**
 * Lets the dashboard call the API with its session cookie. No other origin is allowed, and the
 * public API has no CORS: its keys are secrets, so the website and other Consumers call it from their servers.
 */
export const corsPlugin = fastifyPlugin(
  async (app, { dashboardUrl, exceptPrefix }: CorsOptions) => {
    const dashboard = {
      origin: [new URL(dashboardUrl).origin],
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
      allowedHeaders: ["Accept-Language", "Content-Type", REQUEST_ID_HEADER],
      // Waiting times after `rate_limited`: ours, and better-auth's own header.
      exposedHeaders: [REQUEST_ID_HEADER, "Retry-After", "X-Retry-After"],
      maxAge: 86_400,
    };
    await app.register(cors, {
      // By path and not by route, because a preflight request reaches no route.
      delegator: async ({ url }: FastifyRequest) =>
        url === exceptPrefix || url.startsWith(`${exceptPrefix}/`) ? { origin: false } : dashboard,
    });
  },
  { name: "cors" },
);
