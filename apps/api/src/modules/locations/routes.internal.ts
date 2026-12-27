import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { actorOf } from "../../http/access.ts";
import { rateLimit } from "../../http/rate-limit.ts";
import { createRateLimiter } from "../../infrastructure/rate-limit.ts";
import { LocationSchema } from "../../schemas/location.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { LocationError } from "./errors.ts";
import { MAX_HITS } from "./photon.ts";
import { LocationQuerySchema } from "./schemas.ts";

export const locationsInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  const limit = rateLimit(createRateLimiter(app.redis, "api-rate-limit"), "locations", {
    window: 60,
    max: 30,
  });

  app.get(
    "/locations",
    {
      config: { access: "user" },
      onRequest: limit,
      schema: {
        operationId: "searchLocations",
        tags: ["Locations"],
        summary: `Places and addresses, best first: up to ${MAX_HITS}, in the User's language`,
        querystring: LocationQuerySchema,
        response: {
          200: ResultSchemaOf(z.array(LocationSchema)),
          ...errorResponses(
            CoreError.only("unauthorized", "rate_limited"),
            LocationError.definitions,
          ),
        },
      },
    },
    async (request) =>
      success(await app.locations.search(request.query.search, actorOf(request).language)),
  );
};
