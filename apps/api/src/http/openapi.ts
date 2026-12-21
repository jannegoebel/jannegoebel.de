import type { FastifyInstance } from "fastify";
import { INTERNAL_PREFIX } from "../scopes/internal.ts";
import { PUBLIC_PREFIX } from "../scopes/public.ts";

/** The OpenAPI documents, by file name under `openapi/`. */
export const OPENAPI_DOCUMENTS = { internal: INTERNAL_PREFIX, public: PUBLIC_PREFIX } as const;

export type OpenApiDocumentName = keyof typeof OPENAPI_DOCUMENTS;

/** Each document as committed: two-space JSON with a final newline. */
export async function renderOpenApiDocuments(
  app: FastifyInstance,
): Promise<Record<OpenApiDocumentName, string>> {
  const entries = await Promise.all(
    Object.entries(OPENAPI_DOCUMENTS).map(async ([name, prefix]) => {
      const response = await app.inject({ url: `${prefix}/docs/openapi.json` });
      if (response.statusCode !== 200) {
        throw new Error(`Could not read the ${name} OpenAPI document (${response.statusCode})`);
      }
      return [name, `${JSON.stringify(response.json(), null, 2)}\n`] as const;
    }),
  );
  return Object.fromEntries(entries) as Record<OpenApiDocumentName, string>;
}
