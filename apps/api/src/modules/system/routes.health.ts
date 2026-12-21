import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { success } from "../../schemas/result.ts";
import { checkServices } from "./service.ts";

export const HEALTH_PATH = "/health";

/** Container probe outside both scopes: 503 while MongoDB or Redis is down. Not documented. */
export const healthRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    HEALTH_PATH,
    { config: { access: "anonymous" }, schema: { hide: true } },
    async (_, reply) => {
      const services = await checkServices(app);
      if (Object.values(services).every((state) => state === "up")) {
        return success(services, "healthy");
      }
      return reply.code(503).send({ ok: false, message: "service_unavailable", data: null });
    },
  );
};
