import type { FastifyRequest } from "fastify";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { AUTH_RATE_LIMIT_PREFIX, SIGN_IN_LIMIT } from "../../auth/auth.ts";
import { CoreError } from "../../errors/core-errors.ts";
import type { Actor } from "../../http/access.ts";
import { rateLimit } from "../../http/rate-limit.ts";
import { createRateLimiter } from "../../infrastructure/rate-limit.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import {
  AccountSessionListSchema,
  EmailVerificationSchema,
  EndedSessionsSchema,
  MeSchema,
  MeUpdateSchema,
  SessionParamsSchema,
  SignInMethodsSchema,
} from "./schemas.ts";
import { AccountError } from "./errors.ts";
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
  const account = createAccountService(app.mongo.database, app.auth, {
    google: app.googleSignIn,
  });
  // Guessing the password here counts as signing in.
  const signInLimit = rateLimit(
    createRateLimiter(app.redis, AUTH_RATE_LIMIT_PREFIX),
    "sign-in",
    SIGN_IN_LIMIT,
  );
  // The sign-in page asks once per visit; the limit only keeps anonymous callers off the database.
  const methodsLimit = rateLimit(
    createRateLimiter(app.redis, "api-rate-limit"),
    "sign-in-methods",
    {
      window: 60,
      max: 60,
    },
  );

  app.post(
    "/email-verification",
    {
      config: { access: "anonymous" },
      onRequest: signInLimit,
      schema: {
        operationId: "confirmEmail",
        tags: ["Account"],
        summary: "Confirms the email address with the link from the mail and the password",
        description: "Does not sign in.",
        body: EmailVerificationSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(AccountError.definitions, CoreError.only("rate_limited")),
        },
      },
    },
    async (request) => {
      const client = clientOf(request);
      try {
        await account.confirmEmail(request.body.token, request.body.password);
      } catch (error) {
        await app.audit.record({ type: "email.verified", outcome: "failed", client });
        throw error;
      }
      await app.audit.record({ type: "email.verified", client });
      return success(null);
    },
  );

  app.get(
    "/sign-in-methods",
    {
      config: { access: "anonymous" },
      onRequest: methodsLimit,
      schema: {
        operationId: "getSignInMethods",
        tags: ["Account"],
        summary: "Which ways to sign in the sign-in page offers",
        response: {
          200: ResultSchemaOf(SignInMethodsSchema),
          ...errorResponses(CoreError.only("rate_limited")),
        },
      },
    },
    async () => success(await account.signInMethods()),
  );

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
