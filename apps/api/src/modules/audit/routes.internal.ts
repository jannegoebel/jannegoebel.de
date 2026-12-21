import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { AuditEventPageSchema, AuditEventQuerySchema } from "./schemas.ts";

export const auditInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/audit-events",
    {
      config: { access: "user" },
      schema: {
        operationId: "listAuditEvents",
        tags: ["Audit"],
        summary: "The audit log, newest first, one page at a time",
        querystring: AuditEventQuerySchema,
        response: {
          200: ResultSchemaOf(AuditEventPageSchema),
          ...errorResponses(CoreError.only("unauthorized")),
        },
      },
    },
    async (request) => success(await app.audit.list(request.query)),
  );
};
