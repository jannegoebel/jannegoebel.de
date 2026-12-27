import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { LegalPageError } from "./errors.ts";
import {
  LegalDraftInputSchema,
  LegalPageParamsSchema,
  LegalPageSchema,
  LegalPageSummarySchema,
  LegalPublicationSchema,
  LegalRevisionSchema,
  LegalVersionParamsSchema,
  LegalVersionSchema,
  LegalVersionSummarySchema,
} from "./schemas.ts";

const read = CoreError.only("unauthorized");
const write = CoreError.only("unauthorized", "forbidden");
const versionNotFound = LegalPageError.only("legal_version_not_found");

export const legalPagesInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/legal-pages",
    {
      config: { access: "user" },
      schema: {
        operationId: "listLegalPages",
        tags: ["Legal pages"],
        summary: "Imprint and privacy policy with state and date",
        response: {
          200: ResultSchemaOf(z.array(LegalPageSummarySchema)),
          ...errorResponses(read),
        },
      },
    },
    async () => success(await app.legalPages.list()),
  );

  app.get(
    "/legal-pages/:key",
    {
      config: { access: "user" },
      schema: {
        operationId: "getLegalPage",
        tags: ["Legal pages"],
        summary: "A legal text with its draft, its last version and what keeps it from publishing",
        params: LegalPageParamsSchema,
        response: { 200: ResultSchemaOf(LegalPageSchema), ...errorResponses(read) },
      },
    },
    async (request) => success(await app.legalPages.get(request.params.key)),
  );

  app.put(
    "/legal-pages/:key/draft",
    {
      config: { access: "user" },
      schema: {
        operationId: "saveLegalPageDraft",
        tags: ["Legal pages"],
        summary: "Save the draft; refused if it was saved elsewhere since its revision",
        params: LegalPageParamsSchema,
        body: LegalDraftInputSchema,
        response: {
          200: ResultSchemaOf(LegalPageSchema),
          ...errorResponses(write, LegalPageError.only("legal_page_conflict")),
        },
      },
    },
    async (request) =>
      success(await app.legalPages.saveDraft(request.params.key, request.body), "draft_saved"),
  );

  app.post(
    "/legal-pages/:key/publish",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "publishLegalPage",
        tags: ["Legal pages"],
        summary: "Publish the draft as a version that never changes; needs both languages",
        params: LegalPageParamsSchema,
        body: LegalPublicationSchema,
        response: {
          200: ResultSchemaOf(LegalPageSchema),
          ...errorResponses(
            write,
            LegalPageError.only(
              "legal_page_conflict",
              "legal_page_incomplete",
              "effective_date_invalid",
            ),
          ),
        },
      },
    },
    async (request) => {
      const { page, changed } = await app.legalPages.publish(request.params.key, request.body);
      if (changed) {
        await app.audit.record({ type: "legal_page.published", client: clientOf(request) });
      }
      return success(page, changed ? "legal_page_published" : "legal_page_unchanged");
    },
  );

  app.post(
    "/legal-pages/:key/discard",
    {
      config: { access: "user" },
      schema: {
        operationId: "discardLegalPageDraft",
        tags: ["Legal pages"],
        summary: "Set the draft back to the last version",
        params: LegalPageParamsSchema,
        body: LegalRevisionSchema,
        response: {
          200: ResultSchemaOf(LegalPageSchema),
          ...errorResponses(
            write,
            LegalPageError.only("legal_page_conflict", "legal_page_not_published"),
          ),
        },
      },
    },
    async (request) =>
      success(
        await app.legalPages.discard(request.params.key, request.body.revision),
        "draft_discarded",
      ),
  );

  app.get(
    "/legal-pages/:key/versions",
    {
      config: { access: "user" },
      schema: {
        operationId: "listLegalPageVersions",
        tags: ["Legal pages"],
        summary: "Every version there ever was, newest first",
        params: LegalPageParamsSchema,
        response: {
          200: ResultSchemaOf(z.array(LegalVersionSummarySchema)),
          ...errorResponses(read),
        },
      },
    },
    async (request) => success(await app.legalPages.listVersions(request.params.key)),
  );

  app.get(
    "/legal-pages/:key/versions/:versionId",
    {
      config: { access: "user" },
      schema: {
        operationId: "getLegalPageVersion",
        tags: ["Legal pages"],
        summary: "A version with its text, to look at",
        params: LegalVersionParamsSchema,
        response: {
          200: ResultSchemaOf(LegalVersionSchema),
          ...errorResponses(read, versionNotFound),
        },
      },
    },
    async (request) =>
      success(await app.legalPages.getVersion(request.params.key, request.params.versionId)),
  );

  app.post(
    "/legal-pages/:key/versions/:versionId/restore",
    {
      config: { access: "user" },
      schema: {
        operationId: "restoreLegalPageVersion",
        tags: ["Legal pages"],
        summary: "Make a version the draft; the website changes when it is published",
        params: LegalVersionParamsSchema,
        body: LegalRevisionSchema,
        response: {
          200: ResultSchemaOf(LegalPageSchema),
          ...errorResponses(write, versionNotFound, LegalPageError.only("legal_page_conflict")),
        },
      },
    },
    async (request) => {
      const { key, versionId } = request.params;
      return success(
        await app.legalPages.restore(key, versionId, request.body.revision),
        "version_restored",
      );
    },
  );
};
