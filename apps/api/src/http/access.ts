import fastifyPlugin from "fastify-plugin";

/**
 * Who may call a route. Every route in a scope declares one; there are no roles, because the
 * dashboard has one User (ADR 0001).
 * - `anonymous`: anyone
 * - `user`: the signed-in User (sessions arrive in phase 1)
 * - `consumer`: a server with an API key, such as the website (API keys arrive in phase 3)
 */
export type Access = "anonymous" | "user" | "consumer";

declare module "fastify" {
  interface FastifyContextConfig {
    access?: Access;
  }
}

/** Fails the start when a route in the scope does not declare `config.access`. */
export const accessDeclarationPlugin = fastifyPlugin(
  async (app) => {
    app.addHook("onRoute", (route) => {
      if (route.schema?.hide || route.config?.access) return;
      const methods = [route.method].flat().join(",");
      throw new Error(`Route ${methods} ${route.url} must declare config.access`);
    });
  },
  { name: "access-declaration" },
);
