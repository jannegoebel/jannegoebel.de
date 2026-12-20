import fastifyPlugin from "fastify-plugin";
import { REQUEST_ID_HEADER } from "./logger.ts";

/** Echoes the request ID, so callers can quote it when reporting a problem. */
export const requestIdPlugin = fastifyPlugin(
  async (app) => {
    app.addHook("onRequest", async (request, reply) => {
      reply.header(REQUEST_ID_HEADER, request.id);
    });
  },
  { name: "request-id" },
);
