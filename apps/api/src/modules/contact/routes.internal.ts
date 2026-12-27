import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { IconError } from "../icons/errors.ts";
import { ContactError } from "./errors.ts";
import {
  ContactMethodInputSchema,
  ContactMethodOrderSchema,
  ContactMethodParamsSchema,
  ContactMethodSchema,
} from "./schemas.ts";

const write = CoreError.only("unauthorized", "forbidden");
const notFound = ContactError.only("contact_method_not_found");

export const contactInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/contact-methods",
    {
      config: { access: "user" },
      schema: {
        operationId: "listContactMethods",
        tags: ["Contact"],
        summary: "Every contact method in its order, with its icon ready to draw",
        response: {
          200: ResultSchemaOf(z.array(ContactMethodSchema)),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async () => success(await app.contact.list()),
  );

  app.post(
    "/contact-methods",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "createContactMethod",
        tags: ["Contact"],
        summary: "Add a contact method at the end; the website shows it at once",
        body: ContactMethodInputSchema,
        response: {
          200: ResultSchemaOf(ContactMethodSchema),
          ...errorResponses(write, IconError.definitions),
        },
      },
    },
    async (request) => success(await app.contact.create(request.body), "contact_method_created"),
  );

  app.put(
    "/contact-methods/order",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "setContactMethodOrder",
        tags: ["Contact"],
        summary: "Sort the contact methods",
        body: ContactMethodOrderSchema,
        response: {
          200: ResultSchemaOf(z.array(ContactMethodSchema)),
          ...errorResponses(write, ContactError.only("contact_methods_outdated")),
        },
      },
    },
    async (request) => success(await app.contact.setOrder(request.body.contactMethods)),
  );

  app.put(
    "/contact-methods/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "updateContactMethod",
        tags: ["Contact"],
        summary: "Replace a contact method where it stands; the website shows it at once",
        params: ContactMethodParamsSchema,
        body: ContactMethodInputSchema,
        response: {
          200: ResultSchemaOf(ContactMethodSchema),
          ...errorResponses(write, notFound, IconError.definitions),
        },
      },
    },
    async (request) =>
      success(await app.contact.update(request.params.id, request.body), "contact_method_updated"),
  );

  app.delete(
    "/contact-methods/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "deleteContactMethod",
        tags: ["Contact"],
        summary: "Delete a contact method",
        params: ContactMethodParamsSchema,
        response: { 200: ResultSchemaOf(z.null()), ...errorResponses(write, notFound) },
      },
    },
    async (request) => {
      await app.contact.delete(request.params.id);
      await app.audit.record({ type: "contact_method.deleted", client: clientOf(request) });
      return success(null, "contact_method_deleted");
    },
  );
};
