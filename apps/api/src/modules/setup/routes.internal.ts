import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { rateLimit } from "../../http/rate-limit.ts";
import { createRateLimiter } from "../../infrastructure/rate-limit.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { SetupError } from "./errors.ts";
import {
  SetupCodeCheckSchema,
  SetupInputSchema,
  SetupResultSchema,
  SetupStateSchema,
} from "./schemas.ts";

export const setupInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  // Five tries a minute are plenty for a person and hopeless for guessing a code.
  const limit = rateLimit(createRateLimiter(app.redis, "api-rate-limit"), "setup", {
    window: 60,
    max: 5,
  });
  const errors = errorResponses(SetupError.definitions, CoreError.only("rate_limited"));

  app.get(
    "/setup",
    {
      config: { access: "anonymous" },
      schema: {
        operationId: "getSetupState",
        tags: ["Setup"],
        summary: "Whether the first setup is still open",
        response: { 200: ResultSchemaOf(SetupStateSchema), ...errorResponses() },
      },
    },
    async () => success({ open: await app.setup.isOpen() }),
  );

  app.post(
    "/setup/code",
    {
      config: { access: "anonymous" },
      onRequest: limit,
      schema: {
        operationId: "checkSetupCode",
        tags: ["Setup"],
        summary: "Checks the setup code from the API's log, for the first step",
        body: SetupCodeCheckSchema,
        response: { 200: ResultSchemaOf(z.null()), ...errors },
      },
    },
    async (request) => {
      await app.setup.checkCode(request.body.code);
      return success(null);
    },
  );

  app.post(
    "/setup",
    {
      config: { access: "anonymous" },
      onRequest: limit,
      schema: {
        operationId: "runSetup",
        tags: ["Setup"],
        summary: "Creates the User and sends the mail to confirm the address",
        description: "Afterwards setup is closed for good.",
        body: SetupInputSchema,
        response: { 200: ResultSchemaOf(SetupResultSchema), ...errors },
      },
    },
    async (request) => {
      const result = await app.setup.run(request.body);
      await app.audit.record({
        type: "setup.completed",
        client: { ip: request.ip, userAgent: request.headers["user-agent"] },
      });
      return success(result);
    },
  );
};
