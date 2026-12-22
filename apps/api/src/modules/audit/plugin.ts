import fastifyPlugin from "fastify-plugin";
import { type AuditListener, type AuditService, createAuditService } from "./service.ts";

declare module "fastify" {
  interface FastifyInstance {
    audit: Pick<AuditService, "record" | "list">;
  }
}

export const auditPlugin = fastifyPlugin(
  async (app, { connect, onRecorded }: { connect: boolean; onRecorded?: AuditListener }) => {
    const service = createAuditService(app.mongo.database, app.log, onRecorded);
    if (connect) await service.prepare();
    app.decorate("audit", service);
  },
  { name: "audit", dependencies: ["database"] },
);
