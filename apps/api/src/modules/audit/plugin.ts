import fastifyPlugin from "fastify-plugin";
import { type AuditService, createAuditService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    audit: Pick<AuditService, "record" | "list">;
  }
}

export const auditPlugin = fastifyPlugin(
  async (app, { connect }: { connect: boolean }) => {
    const service = createAuditService(app.mongo.database, app.log);
    if (connect) await service.prepare();
    app.decorate("audit", service);
  },
  { name: "audit", dependencies: ["database"] },
);
