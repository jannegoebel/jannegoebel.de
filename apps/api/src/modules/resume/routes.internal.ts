import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { UploadError } from "../uploads/errors.ts";
import { ResumeError } from "./errors.ts";
import { ResumeEntryInputSchema, ResumeEntryParamsSchema, ResumeEntrySchema } from "./schemas.ts";

const write = CoreError.only("unauthorized", "forbidden");
const logoErrors = UploadError.only("upload_not_found", "upload_not_ready");

export const resumeInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/resume",
    {
      config: { access: "user" },
      schema: {
        operationId: "listResumeEntries",
        tags: ["Resume"],
        summary: "Every resume entry, newest first",
        response: {
          200: ResultSchemaOf(z.array(ResumeEntrySchema)),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async () => success(await app.resume.list()),
  );

  app.post(
    "/resume",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "createResumeEntry",
        tags: ["Resume"],
        summary: "Add a resume entry; the website shows it at once",
        body: ResumeEntryInputSchema,
        response: {
          200: ResultSchemaOf(ResumeEntrySchema),
          ...errorResponses(write, logoErrors),
        },
      },
    },
    async (request) => success(await app.resume.create(request.body), "resume_entry_created"),
  );

  app.put(
    "/resume/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "updateResumeEntry",
        tags: ["Resume"],
        summary: "Replace a resume entry; the website shows it at once",
        params: ResumeEntryParamsSchema,
        body: ResumeEntryInputSchema,
        response: {
          200: ResultSchemaOf(ResumeEntrySchema),
          ...errorResponses(write, ResumeError.definitions, logoErrors),
        },
      },
    },
    async (request) =>
      success(await app.resume.update(request.params.id, request.body), "resume_entry_updated"),
  );

  app.delete(
    "/resume/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "deleteResumeEntry",
        tags: ["Resume"],
        summary: "Delete a resume entry; its logo goes after 7 days",
        params: ResumeEntryParamsSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(write, ResumeError.definitions),
        },
      },
    },
    async (request) => {
      await app.resume.delete(request.params.id);
      await app.audit.record({ type: "resume_entry.deleted", client: clientOf(request) });
      return success(null, "resume_entry_deleted");
    },
  );
};
