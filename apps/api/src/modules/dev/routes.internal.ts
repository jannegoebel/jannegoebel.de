import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { UploadError } from "../uploads/errors.ts";
import { DEV_IMAGE_REF, DevImageInputSchema, DevImageSchema } from "./schemas.ts";

/** What the dashboard's `/dev` pages need; not registered in production. */
export const devInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  const current = async () => ({ image: (await app.uploads.imagesOf(DEV_IMAGE_REF))[0] ?? null });

  app.get(
    "/dev/image",
    {
      config: { access: "user" },
      schema: {
        operationId: "getDevImage",
        tags: ["Dev"],
        summary: "The image of the dev pages, not in production",
        response: {
          200: ResultSchemaOf(DevImageSchema),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async () => success(await current()),
  );

  app.put(
    "/dev/image",
    {
      config: { access: "user" },
      schema: {
        operationId: "setDevImage",
        tags: ["Dev"],
        summary: "Set or clear the image of the dev pages, not in production",
        body: DevImageInputSchema,
        response: {
          200: ResultSchemaOf(DevImageSchema),
          ...errorResponses(
            CoreError.only("unauthorized", "forbidden"),
            UploadError.only("upload_not_found", "upload_not_ready"),
          ),
        },
      },
    },
    async (request) => {
      const { uploadId } = request.body;
      // Uses it like any document would: the one it replaces is released. In a transaction, as a
      // document's save would be: two saves at once could otherwise each drop the other's image.
      const session = app.mongo.client.startSession();
      try {
        await session.withTransaction(() =>
          app.uploads.sync(DEV_IMAGE_REF, uploadId === null ? [] : [uploadId], { session }),
        );
      } finally {
        await session.endSession();
      }
      return success(await current());
    },
  );
};
