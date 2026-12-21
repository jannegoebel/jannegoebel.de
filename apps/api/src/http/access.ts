import type { FastifyRequest } from "fastify";
import fastifyPlugin from "fastify-plugin";
import { CoreError } from "../errors/core-errors.ts";

/**
 * Who may call a route. Every route in a scope declares one; there are no roles, because the
 * dashboard has one User (ADR 0001).
 * - `anonymous`: anyone
 * - `user`: the signed-in User
 * - `consumer`: a server with an API key, such as the website (API keys arrive in phase 3)
 */
export type Access = "anonymous" | "user" | "consumer";

declare module "fastify" {
  interface FastifyContextConfig {
    access?: Access;
  }
}

/** The signed-in User behind a request. */
export type Actor = { userId: string };

declare module "fastify" {
  interface FastifyRequest {
    /** Who is calling; null on routes that do not need to know. */
    actor: Actor | null;
  }
}

/** Finds out who sent a request; null when nobody is signed in. */
export type Authenticate = (request: FastifyRequest) => Promise<Actor | null>;

/** Answers `unauthorized` on `user` routes unless someone is signed in. */
export const accessEnforcementPlugin = fastifyPlugin(
  async (app, { authenticate }: { authenticate: Authenticate }) => {
    app.decorateRequest("actor", null);
    app.addHook("onRequest", async (request) => {
      if (request.routeOptions.config.access !== "user") return;
      request.actor = await authenticate(request);
      if (!request.actor) throw CoreError("unauthorized");
    });
  },
  { name: "access-enforcement" },
);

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
