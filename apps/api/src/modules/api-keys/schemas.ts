import type { ObjectId } from "mongodb";
import { z } from "zod";

export const ApiKeyInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(60)
      .meta({ description: "Who uses the key, e.g. website; unique, ignoring case" }),
  })
  .meta({ id: "ApiKeyFields" });

export type ApiKeyInput = z.infer<typeof ApiKeyInputSchema>;

export const ApiKeySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    prefix: z.string().meta({ description: "The key's first characters, to recognise it" }),
    createdAt: z.iso.datetime(),
    lastUsedAt: z.iso
      .datetime()
      .nullable()
      .meta({ description: "To five minutes; null until the first use" }),
  })
  .meta({ id: "ApiKey" });

export type ApiKey = z.infer<typeof ApiKeySchema>;

export const NewApiKeySchema = z
  .object({
    apiKey: ApiKeySchema,
    key: z.string().meta({ description: "The key itself, returned only this once" }),
  })
  .meta({ id: "NewApiKey" });

export type NewApiKey = z.infer<typeof NewApiKeySchema>;

export const ApiKeyParamsSchema = z.object({ id: z.string() });

export type ApiKeyDocument = {
  _id: ObjectId;
  name: string;
  hash: string;
  prefix: string;
  lastUsedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
