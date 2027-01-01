import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { UploadError } from "../uploads/errors.ts";
import { LandmarkError } from "./errors.ts";
import { LandmarkInputSchema, LandmarkParamsSchema, LandmarkSchema } from "./schemas.ts";

const write = CoreError.only("unauthorized", "forbidden");
const imageErrors = UploadError.only("upload_not_found", "upload_not_ready");

export const landmarksInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/landmarks",
    {
      config: { access: "user" },
      schema: {
        operationId: "listLandmarks",
        tags: ["Landmarks"],
        summary: "Every landmark, newest first; those without a date at the end",
        response: {
          200: ResultSchemaOf(z.array(LandmarkSchema)),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async () => success(await app.landmarks.list()),
  );

  app.post(
    "/landmarks",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "createLandmark",
        tags: ["Landmarks"],
        summary: "Add a landmark; the website shows it at once",
        body: LandmarkInputSchema,
        response: {
          200: ResultSchemaOf(LandmarkSchema),
          ...errorResponses(write, imageErrors),
        },
      },
    },
    async (request) => success(await app.landmarks.create(request.body), "landmark_created"),
  );

  app.put(
    "/landmarks/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "updateLandmark",
        tags: ["Landmarks"],
        summary: "Replace a landmark; the website shows it at once",
        params: LandmarkParamsSchema,
        body: LandmarkInputSchema,
        response: {
          200: ResultSchemaOf(LandmarkSchema),
          ...errorResponses(write, LandmarkError.definitions, imageErrors),
        },
      },
    },
    async (request) =>
      success(await app.landmarks.update(request.params.id, request.body), "landmark_updated"),
  );

  app.delete(
    "/landmarks/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "deleteLandmark",
        tags: ["Landmarks"],
        summary: "Delete a landmark; its images go after 7 days",
        params: LandmarkParamsSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(write, LandmarkError.definitions),
        },
      },
    },
    async (request) => {
      await app.landmarks.delete(request.params.id);
      await app.audit.record({ type: "landmark.deleted", client: clientOf(request) });
      return success(null, "landmark_deleted");
    },
  );
};
