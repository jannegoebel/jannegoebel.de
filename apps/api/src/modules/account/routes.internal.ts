import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import type { Actor } from "../../http/access.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import {
  AccountSessionListSchema,
  EndedSessionsSchema,
  MeSchema,
  MeUpdateSchema,
  SessionParamsSchema,
} from "./schemas.ts";
import { createAccountService } from "./service.ts";

const READ_ERRORS = errorResponses(CoreError.only("unauthorized"));
/** Changes also check the origin. */
const WRITE_ERRORS = errorResponses(CoreError.only("unauthorized", "forbidden"));

/** The access check ran before, so there is an actor. */
const actorOf = (request: FastifyRequest) => request.actor as Actor;
const clientOf = (request: FastifyRequest) => ({
  ip: request.ip,
  userAgent: request.headers["user-agent"],
});

export const accountInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  const account = createAccountService(app.mongo.database);

  app.get(
    "/me",
    {
      config: { access: "user" },
      schema: {
        operationId: "getMe",
        tags: ["Account"],
        summary: "The signed-in User",
        response: { 200: ResultSchemaOf(MeSchema), ...READ_ERRORS },
      },
    },
    async (request) => success(await account.me(actorOf(request).userId)),
  );

  app.patch(
    "/me",
    {
      config: { access: "user" },
      schema: {
        operationId: "updateMe",
        tags: ["Account"],
        summary: "Changes name or language",
        description: "Username and email cannot be changed yet.",
        body: MeUpdateSchema,
        response: { 200: ResultSchemaOf(MeSchema), ...WRITE_ERRORS },
      },
    },
    async (request) => success(await account.update(actorOf(request).userId, request.body)),
  );

  app.get(
    "/me/sessions",
    {
      config: { access: "user" },
      schema: {
        operationId: "listMySessions",
        tags: ["Account"],
        summary: "Where the User is signed in",
        response: { 200: ResultSchemaOf(AccountSessionListSchema), ...READ_ERRORS },
      },
    },
    async (request) => {
      const { userId, sessionId } = actorOf(request);
      return success(await account.sessions(userId, sessionId));
    },
  );

  app.delete(
    "/me/sessions/others",
    {
      config: { access: "user" },
      schema: {
        operationId: "endOtherSessions",
        tags: ["Account"],
        summary: "Signs out everywhere but here",
        response: { 200: ResultSchemaOf(EndedSessionsSchema), ...WRITE_ERRORS },
      },
    },
    async (request) => {
      const { userId, sessionId } = actorOf(request);
      const ended = await account.endOthers(userId, sessionId);
      if (ended > 0) await app.audit.record({ type: "session.revoked", client: clientOf(request) });
      return success({ ended });
    },
  );

  app.delete(
    "/me/sessions/:id",
    {
      config: { access: "user" },
      schema: {
        operationId: "endMySession",
        tags: ["Account"],
        summary: "Ends one session",
        description: "Ending the current one signs out.",
        params: SessionParamsSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(CoreError.only("unauthorized", "forbidden", "not_found")),
        },
      },
    },
    async (request) => {
      await account.end(actorOf(request).userId, request.params.id);
      await app.audit.record({ type: "session.revoked", client: clientOf(request) });
      return success(null);
    },
  );
};
