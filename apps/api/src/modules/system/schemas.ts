import { z } from "zod";

export const ServiceStateSchema = z
  .enum(["up", "down"])
  .meta({ id: "ServiceState", description: "Whether the API can reach the service" });

const version = z.string().meta({ description: "Running platform version, e.g. 2.1.0" });

export const InternalStatusSchema = z
  .object({
    version,
    commit: z
      .string()
      .nullable()
      .meta({ description: "Running commit, short hash; null when unknown" }),
    mongodb: ServiceStateSchema,
    redis: ServiceStateSchema,
  })
  .meta({ id: "InternalStatus" });

export const PublicStatusSchema = z.object({ version }).meta({ id: "PublicStatus" });

export type ServiceState = z.infer<typeof ServiceStateSchema>;
