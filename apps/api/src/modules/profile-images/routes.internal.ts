import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { UploadError } from "../uploads/errors.ts";
import { ProfileImageError } from "./errors.ts";
import {
  ProfileImageInputSchema,
  ProfileImageParamsSchema,
  ProfileImageSchema,
} from "./schemas.ts";

const write = CoreError.only("unauthorized", "forbidden");

export const profileImagesInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/profile-images",
    {
      config: { access: "user" },
      schema: {
        operationId: "listProfileImages",
        tags: ["Profile images"],
        summary: "Every profile image, newest first",
        response: {
          200: ResultSchemaOf(z.array(ProfileImageSchema)),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async () => success(await app.profileImages.list()),
  );

  app.post(
    "/profile-images",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "addProfileImage",
        tags: ["Profile images"],
        summary: "Make a ready upload a profile image; adding it again changes nothing",
        body: ProfileImageInputSchema,
        response: {
          200: ResultSchemaOf(ProfileImageSchema),
          ...errorResponses(write, UploadError.only("upload_not_found", "upload_not_ready")),
        },
      },
    },
    async (request) =>
      success(await app.profileImages.add(request.body.upload), "profile_image_added"),
  );

  app.delete(
    "/profile-images/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "deleteProfileImage",
        tags: ["Profile images"],
        summary: "Delete a profile image; its files go after 7 days",
        params: ProfileImageParamsSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(write, ProfileImageError.definitions),
        },
      },
    },
    async (request) => {
      await app.profileImages.delete(request.params.id);
      await app.audit.record({ type: "profile_image.deleted", client: clientOf(request) });
      return success(null, "profile_image_deleted");
    },
  );
};
