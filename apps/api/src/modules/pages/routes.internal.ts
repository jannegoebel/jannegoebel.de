import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { UploadError } from "../uploads/errors.ts";
import { PageError } from "./errors.ts";
import {
  DraftInputSchema,
  DraftRevisionSchema,
  IdParamsSchema,
  NewSubpageSchema,
  PageOrderSchema,
  PageSchema,
  PageSummarySchema,
  PreviousSlugParamsSchema,
  TemplateInputSchema,
  TemplateSchema,
  VersionParamsSchema,
  VersionSchema,
  VersionSummarySchema,
} from "./schemas.ts";

const read = CoreError.only("unauthorized");
const write = CoreError.only("unauthorized", "forbidden");
const pageNotFound = PageError.only("page_not_found");
const collectionErrors = {
  ...CoreError.only("not_found"),
  ...PageError.only("collection_not_multiton"),
};
const uploadErrors = UploadError.only("upload_not_found", "upload_not_ready");

export const pagesInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  const audit =
    (type: "page.published" | "page.unpublished" | "page.deleted" | "page.restored") =>
    async (request: Parameters<typeof clientOf>[0]) =>
      app.audit.record({ type, client: clientOf(request) });

  app.get(
    "/collections/:id/pages",
    {
      config: { access: "user" },
      schema: {
        operationId: "listSubpages",
        tags: ["Pages"],
        summary: "The subpages of a multiton, in their order",
        params: IdParamsSchema,
        response: {
          200: ResultSchemaOf(z.array(PageSummarySchema)),
          ...errorResponses(read, collectionErrors),
        },
      },
    },
    async (request) => success(await app.pages.listSubpages(request.params.id)),
  );

  app.post(
    "/collections/:id/pages",
    {
      config: { access: "user" },
      schema: {
        operationId: "createSubpage",
        tags: ["Pages"],
        summary: "Create a subpage at the end, empty or from a template",
        params: IdParamsSchema,
        body: NewSubpageSchema,
        response: {
          200: ResultSchemaOf(PageSchema),
          ...errorResponses(
            write,
            collectionErrors,
            PageError.only("template_not_found"),
            uploadErrors,
          ),
        },
      },
    },
    async (request) =>
      success(await app.pages.createSubpage(request.params.id, request.body), "page_created"),
  );

  app.put(
    "/collections/:id/pages/order",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "setSubpageOrder",
        tags: ["Pages"],
        summary: "Sort the subpages by hand, for the sort order manual",
        params: IdParamsSchema,
        body: PageOrderSchema,
        response: {
          200: ResultSchemaOf(z.array(PageSummarySchema)),
          ...errorResponses(write, collectionErrors, PageError.only("pages_outdated")),
        },
      },
    },
    async (request) => success(await app.pages.setOrder(request.params.id, request.body.pages)),
  );

  app.get(
    "/pages/:id",
    {
      config: { access: "user" },
      schema: {
        operationId: "getPage",
        tags: ["Pages"],
        summary: "A page with its draft, its published state and what keeps it from publishing",
        params: IdParamsSchema,
        response: { 200: ResultSchemaOf(PageSchema), ...errorResponses(read, pageNotFound) },
      },
    },
    async (request) => success(await app.pages.get(request.params.id)),
  );

  app.put(
    "/pages/:id/draft",
    {
      config: { access: "user" },
      schema: {
        operationId: "saveDraft",
        tags: ["Pages"],
        summary: "Save the draft; refused if it was saved elsewhere since its revision",
        params: IdParamsSchema,
        body: DraftInputSchema,
        response: {
          200: ResultSchemaOf(PageSchema),
          ...errorResponses(
            write,
            pageNotFound,
            PageError.only("page_conflict", "slug_taken", "property_not_found"),
            uploadErrors,
          ),
        },
      },
    },
    async (request) =>
      success(await app.pages.saveDraft(request.params.id, request.body), "draft_saved"),
  );

  app.post(
    "/pages/:id/publish",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "publishPage",
        tags: ["Pages"],
        summary: "Publish the draft and keep it as a version; needs both languages",
        params: IdParamsSchema,
        body: DraftRevisionSchema,
        response: {
          200: ResultSchemaOf(PageSchema),
          ...errorResponses(
            write,
            pageNotFound,
            PageError.only("page_conflict", "page_incomplete", "slug_taken"),
          ),
        },
      },
    },
    async (request) => {
      const { page, changed } = await app.pages.publish(request.params.id, request.body.revision);
      if (changed) await audit("page.published")(request);
      return success(page, changed ? "page_published" : "page_unchanged");
    },
  );

  app.post(
    "/pages/:id/discard",
    {
      config: { access: "user" },
      schema: {
        operationId: "discardDraft",
        tags: ["Pages"],
        summary: "Set the draft back to what the website shows",
        params: IdParamsSchema,
        body: DraftRevisionSchema,
        response: {
          200: ResultSchemaOf(PageSchema),
          ...errorResponses(
            write,
            pageNotFound,
            PageError.only("page_conflict", "page_not_published"),
          ),
        },
      },
    },
    async (request) =>
      success(await app.pages.discard(request.params.id, request.body.revision), "draft_discarded"),
  );

  app.post(
    "/pages/:id/unpublish",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "unpublishPage",
        tags: ["Pages"],
        summary: "Take a subpage off the website; draft and versions stay",
        params: IdParamsSchema,
        response: {
          200: ResultSchemaOf(PageSchema),
          ...errorResponses(
            write,
            pageNotFound,
            PageError.only("page_not_published", "page_is_singleton"),
          ),
        },
      },
    },
    async (request) => {
      const page = await app.pages.unpublish(request.params.id);
      await audit("page.unpublished")(request);
      return success(page, "page_unpublished");
    },
  );

  app.delete(
    "/pages/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "deletePage",
        tags: ["Pages"],
        summary: "Delete a subpage with its versions; its images are kept for 7 days",
        params: IdParamsSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(write, pageNotFound, PageError.only("page_is_singleton")),
        },
      },
    },
    async (request) => {
      await app.pages.delete(request.params.id);
      await audit("page.deleted")(request);
      return success(null, "page_deleted");
    },
  );

  app.get(
    "/pages/:id/versions",
    {
      config: { access: "user" },
      schema: {
        operationId: "listVersions",
        tags: ["Pages"],
        summary: "The page's last 20 publications with what each changed, newest first",
        params: IdParamsSchema,
        response: {
          200: ResultSchemaOf(z.array(VersionSummarySchema)),
          ...errorResponses(read, pageNotFound),
        },
      },
    },
    async (request) => success(await app.pages.listVersions(request.params.id)),
  );

  app.get(
    "/pages/:id/versions/:versionId",
    {
      config: { access: "user" },
      schema: {
        operationId: "getVersion",
        tags: ["Pages"],
        summary: "A version with its content, to look at",
        params: VersionParamsSchema,
        response: {
          200: ResultSchemaOf(VersionSchema),
          ...errorResponses(read, pageNotFound, PageError.only("version_not_found")),
        },
      },
    },
    async (request) =>
      success(await app.pages.getVersion(request.params.id, request.params.versionId)),
  );

  app.post(
    "/pages/:id/versions/:versionId/restore",
    {
      config: { access: "user" },
      schema: {
        operationId: "restoreVersion",
        tags: ["Pages"],
        summary:
          "Make a version the draft, all but its slug; the website changes when it is published",
        params: VersionParamsSchema,
        body: DraftRevisionSchema,
        response: {
          200: ResultSchemaOf(PageSchema),
          ...errorResponses(
            write,
            pageNotFound,
            PageError.only("page_conflict", "version_not_found"),
            uploadErrors,
          ),
        },
      },
    },
    async (request) => {
      const { id, versionId } = request.params;
      const page = await app.pages.restore(id, versionId, request.body.revision);
      await audit("page.restored")(request);
      return success(page, "version_restored");
    },
  );

  app.delete(
    "/pages/:id/previous-slugs/:entryId",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "removePagePreviousSlug",
        tags: ["Pages"],
        summary: "Stop an old address of a subpage from answering",
        params: PreviousSlugParamsSchema,
        response: {
          200: ResultSchemaOf(PageSchema),
          ...errorResponses(write, pageNotFound, PageError.only("previous_slug_not_found")),
        },
      },
    },
    async (request) =>
      success(await app.pages.removePreviousSlug(request.params.id, request.params.entryId)),
  );

  app.get(
    "/collections/:id/templates",
    {
      config: { access: "user" },
      schema: {
        operationId: "listTemplates",
        tags: ["Templates"],
        summary: "The templates of a multiton, by name",
        params: IdParamsSchema,
        response: {
          200: ResultSchemaOf(z.array(TemplateSchema)),
          ...errorResponses(read, collectionErrors),
        },
      },
    },
    async (request) => success(await app.pages.listTemplates(request.params.id)),
  );

  app.post(
    "/collections/:id/templates",
    {
      config: { access: "user" },
      schema: {
        operationId: "createTemplate",
        tags: ["Templates"],
        summary: "Create a template from a name and blocks",
        params: IdParamsSchema,
        body: TemplateInputSchema,
        response: {
          200: ResultSchemaOf(TemplateSchema),
          ...errorResponses(write, collectionErrors, uploadErrors),
        },
      },
    },
    async (request) =>
      success(await app.pages.createTemplate(request.params.id, request.body), "template_created"),
  );

  app.put(
    "/templates/:id",
    {
      config: { access: "user" },
      schema: {
        operationId: "updateTemplate",
        tags: ["Templates"],
        summary: "Change a template; subpages made from it stay as they are",
        params: IdParamsSchema,
        body: TemplateInputSchema,
        response: {
          200: ResultSchemaOf(TemplateSchema),
          ...errorResponses(write, PageError.only("template_not_found"), uploadErrors),
        },
      },
    },
    async (request) =>
      success(await app.pages.updateTemplate(request.params.id, request.body), "template_updated"),
  );

  app.delete(
    "/templates/:id",
    {
      config: { access: "user" },
      schema: {
        operationId: "deleteTemplate",
        tags: ["Templates"],
        summary: "Delete a template",
        params: IdParamsSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(write, PageError.only("template_not_found")),
        },
      },
    },
    async (request) => {
      await app.pages.deleteTemplate(request.params.id);
      return success(null, "template_deleted");
    },
  );
};
