import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { StorageError } from "../../storage/errors.ts";
import { UploadError } from "./errors.ts";
import {
  NewUploadSchema,
  UploadInputSchema,
  UploadParamsSchema,
  UploadQuerySchema,
  UploadSchema,
} from "./schemas.ts";

/** File uploads: announce a file, PUT it to storage, complete it, then wait until it is ready. */
export const uploadsInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/uploads",
    {
      config: { access: "user" },
      schema: {
        operationId: "createUpload",
        tags: ["Uploads"],
        summary: "Announce a file and get a URL to upload exactly that file to",
        body: UploadInputSchema,
        response: {
          200: ResultSchemaOf(NewUploadSchema),
          ...errorResponses(
            CoreError.only("unauthorized", "forbidden"),
            UploadError.only("upload_too_large", "upload_type_not_allowed"),
            StorageError.definitions,
          ),
        },
      },
    },
    async (request) => success(await app.uploads.create(request.body), "upload_created"),
  );

  app.post(
    "/uploads/:id/complete",
    {
      config: { access: "user" },
      schema: {
        operationId: "completeUpload",
        tags: ["Uploads"],
        summary: "Report that the file is uploaded, so its variants are rendered",
        params: UploadParamsSchema,
        response: {
          200: ResultSchemaOf(UploadSchema),
          ...errorResponses(
            CoreError.only("unauthorized", "forbidden"),
            UploadError.only("upload_not_found", "upload_missing", "upload_mismatch"),
            StorageError.definitions,
          ),
        },
      },
    },
    async (request) => success(await app.uploads.complete(request.params.id)),
  );

  app.get(
    "/uploads",
    {
      config: { access: "user" },
      schema: {
        operationId: "listUploads",
        tags: ["Uploads"],
        summary: "Several uploads at once, e.g. all of a page; unknown ones are left out",
        querystring: UploadQuerySchema,
        response: {
          200: ResultSchemaOf(z.array(UploadSchema)),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async (request) => success(await app.uploads.list(request.query.ids)),
  );

  app.get(
    "/uploads/:id",
    {
      config: { access: "user" },
      schema: {
        operationId: "getUpload",
        tags: ["Uploads"],
        summary: "An upload and whether it is ready; the dashboard asks until it is",
        params: UploadParamsSchema,
        response: {
          200: ResultSchemaOf(UploadSchema),
          ...errorResponses(CoreError.only("unauthorized"), UploadError.only("upload_not_found")),
        },
      },
    },
    async (request) => success(await app.uploads.get(request.params.id)),
  );
};
