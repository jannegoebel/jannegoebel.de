import type { FastifyReply, FastifyRequest } from "fastify";
import fastifyPlugin from "fastify-plugin";
import { CoreError } from "../errors/core-errors.ts";
import type { Language } from "../i18n/languages.ts";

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

/** The signed-in User behind a request, their language and the session they use. */
export type Actor = { userId: string; sessionId: string; language: Language };

declare module "fastify" {
  interface FastifyRequest {
    /** Who is calling; null on routes that do not need to know. */
    actor: Actor | null;
  }
}

/** The actor of a `user` route: its access check ran before, so there is one. */
export const actorOf = (request: FastifyRequest) => request.actor as Actor;

/** Finds out who sent a request; null when nobody is signed in. */
export type Authenticate = (request: FastifyRequest, reply: FastifyReply) => Promise<Actor | null>;

/** Methods that only read; all others change something. */
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export type AccessEnforcementOptions = {
  authenticate: Authenticate;
  /** The only origin that may change something with the session cookie. */
  dashboardOrigin: string;
};

/**
 * On `user` routes: answers `unauthorized` unless someone is signed in, and `forbidden` when a
 * change comes from another origin. `SameSite=Lax` does not separate the website from the API,
 * because both are on the same site, so writes check the `Origin` as well.
 */
export const accessEnforcementPlugin = fastifyPlugin(
  async (app, { authenticate, dashboardOrigin }: AccessEnforcementOptions) => {
    app.decorateRequest("actor", null);
    app.addHook("onRequest", async (request, reply) => {
      if (request.routeOptions.config.access !== "user") return;
      request.actor = await authenticate(request, reply);
      if (!request.actor) throw CoreError("unauthorized");
      // Both: Fastify logs "request completed" through the reply's logger.
      request.log = reply.log = request.log.child({ userId: request.actor.userId });
      if (!SAFE_METHODS.has(request.method) && request.headers.origin !== dashboardOrigin) {
        throw CoreError("forbidden");
      }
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
