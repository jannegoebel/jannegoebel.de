import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { UploadError } from "../uploads/errors.ts";
import { CollectionError } from "./errors.ts";
import {
  CollectionChangesSchema,
  CollectionParamsSchema,
  CollectionSchema,
  ListSettingsInputSchema,
  NewCollectionSchema,
  PreviousSlugParamsSchema,
  PropertiesInputSchema,
} from "./schemas.ts";

const read = CoreError.only("unauthorized");
const write = CoreError.only("unauthorized", "forbidden");
const notFound = CollectionError.only("collection_not_found");

export const collectionsInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/collections",
    {
      config: { access: "user" },
      schema: {
        operationId: "listCollections",
        tags: ["Collections"],
        summary: "Every collection, oldest first",
        response: { 200: ResultSchemaOf(z.array(CollectionSchema)), ...errorResponses(read) },
      },
    },
    async () => success(await app.collections.list()),
  );

  app.post(
    "/collections",
    {
      config: { access: "user" },
      schema: {
        operationId: "createCollection",
        tags: ["Collections"],
        summary: "Create a collection, hidden; a singleton gets its page",
        body: NewCollectionSchema,
        response: {
          200: ResultSchemaOf(CollectionSchema),
          ...errorResponses(write, CollectionError.only("slug_taken", "collection_key_taken")),
        },
      },
    },
    async (request) => {
      const collection = await app.collections.create(request.body);
      await app.audit.record({ type: "collection.created", client: clientOf(request) });
      return success(collection, "collection_created");
    },
  );

  app.get(
    "/collections/:id",
    {
      config: { access: "user" },
      schema: {
        operationId: "getCollection",
        tags: ["Collections"],
        summary: "A collection with its settings",
        params: CollectionParamsSchema,
        response: { 200: ResultSchemaOf(CollectionSchema), ...errorResponses(read, notFound) },
      },
    },
    async (request) => success(await app.collections.get(request.params.id)),
  );

  app.patch(
    "/collections/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "updateCollection",
        tags: ["Collections"],
        summary: "Change label, slug, visibility or description; an old slug keeps answering",
        params: CollectionParamsSchema,
        body: CollectionChangesSchema,
        response: {
          200: ResultSchemaOf(CollectionSchema),
          ...errorResponses(
            write,
            notFound,
            CollectionError.only("slug_taken", "collection_not_multiton", "collection_incomplete"),
            UploadError.only("upload_not_found", "upload_not_ready"),
          ),
        },
      },
    },
    async (request) => {
      const collection = await app.collections.update(request.params.id, request.body);
      await app.audit.record({ type: "collection.updated", client: clientOf(request) });
      return success(collection, "collection_updated");
    },
  );

  app.put(
    "/collections/:id/properties",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "setCollectionProperties",
        tags: ["Collections"],
        summary: "Set a multiton's properties; values of deleted ones leave the drafts",
        params: CollectionParamsSchema,
        body: PropertiesInputSchema,
        response: {
          200: ResultSchemaOf(CollectionSchema),
          ...errorResponses(
            write,
            notFound,
            CollectionError.only(
              "collection_not_multiton",
              "property_type_changed",
              "collection_incomplete",
            ),
          ),
        },
      },
    },
    async (request) => {
      const collection = await app.collections.setProperties(
        request.params.id,
        request.body.properties,
      );
      await app.audit.record({ type: "collection.updated", client: clientOf(request) });
      return success(collection, "collection_updated");
    },
  );

  app.put(
    "/collections/:id/list-settings",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "setCollectionListSettings",
        tags: ["Collections"],
        summary: "How a multiton's overview sorts, shows and filters its subpages",
        params: CollectionParamsSchema,
        body: ListSettingsInputSchema,
        response: {
          200: ResultSchemaOf(CollectionSchema),
          ...errorResponses(
            write,
            notFound,
            CollectionError.only("collection_not_multiton", "list_settings_invalid"),
          ),
        },
      },
    },
    async (request) => {
      const collection = await app.collections.setListSettings(
        request.params.id,
        request.body.listSettings,
      );
      await app.audit.record({ type: "collection.updated", client: clientOf(request) });
      return success(collection, "collection_updated");
    },
  );

  app.delete(
    "/collections/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "deleteCollection",
        tags: ["Collections"],
        summary: "Delete a collection: a multiton without subpages, a singleton with its page",
        params: CollectionParamsSchema,
        response: {
          200: ResultSchemaOf(z.null()),
          ...errorResponses(write, notFound, CollectionError.only("collection_not_empty")),
        },
      },
    },
    async (request) => {
      await app.collections.delete(request.params.id);
      await app.audit.record({ type: "collection.deleted", client: clientOf(request) });
      return success(null, "collection_deleted");
    },
  );

  app.delete(
    "/collections/:id/previous-slugs/:entryId",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "removeCollectionPreviousSlug",
        tags: ["Collections"],
        summary: "Stop an old address of a collection from answering",
        params: PreviousSlugParamsSchema,
        response: {
          200: ResultSchemaOf(CollectionSchema),
          ...errorResponses(write, notFound, CollectionError.only("previous_slug_not_found")),
        },
      },
    },
    async (request) =>
      success(await app.collections.removePreviousSlug(request.params.id, request.params.entryId)),
  );
};
