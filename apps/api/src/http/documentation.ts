import swagger from "@fastify/swagger";
import scalar from "@scalar/fastify-api-reference";
import fastifyPlugin from "fastify-plugin";
import { jsonSchemaTransform, jsonSchemaTransformObject } from "fastify-type-provider-zod";
import { pruneUnusedSchemas } from "./prune-schemas.ts";

/**
 * The version of the API contract under `/v1`, not the platform version: a release must not make
 * the committed documents stale.
 */
export const CONTRACT_VERSION = "1";

export type DocumentationOptions = {
  title: string;
  description: string;
  tags: { name: string; description: string }[];
  /** The header every route of the scope needs an API key in. */
  apiKeyHeader?: string;
};

/**
 * One OpenAPI document for the routes of the scope it is registered in, with the Scalar reference
 * at `<scope>/docs` and the document at `<scope>/docs/openapi.json`.
 */
export const documentationPlugin = fastifyPlugin(
  async (app, { title, description, tags, apiKeyHeader }: DocumentationOptions) => {
    await app.register(swagger, {
      openapi: {
        openapi: "3.1.0",
        info: { title, description, version: CONTRACT_VERSION },
        tags,
        ...(apiKeyHeader && {
          components: {
            securitySchemes: { apiKey: { type: "apiKey", in: "header", name: apiKeyHeader } },
          },
          security: [{ apiKey: [] }],
        }),
      },
      // Adds each route's access as `x-access`, so readers and the contract test see who may
      // call it.
      transform: (input) => {
        const { schema, url } = jsonSchemaTransform(input);
        return { schema: { ...schema, "x-access": input.route.config?.access }, url };
      },
      transformObject: (input) => pruneUnusedSchemas(jsonSchemaTransformObject(input)),
    });

    await app.register(scalar, {
      routePrefix: "/docs",
      // No toolbar, hosted-service prompts, AI agent, telemetry or fonts from Scalar's CDN.
      // Operation IDs name the generated client's functions, so they are shown.
      configuration: {
        pageTitle: title,
        showDeveloperTools: "never",
        agent: { disabled: true },
        mcp: { disabled: true },
        telemetry: false,
        withDefaultFonts: false,
        showOperationId: true,
      },
    });
  },
  { name: "documentation" },
);
