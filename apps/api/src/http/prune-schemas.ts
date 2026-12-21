const SCHEMA_REF = "#/components/schemas/";

function collectRefs(value: unknown, refs: Set<string>): void {
  if (Array.isArray(value)) {
    for (const item of value) collectRefs(item, refs);
    return;
  }
  if (typeof value !== "object" || value === null) return;

  for (const [key, child] of Object.entries(value)) {
    if (key === "$ref" && typeof child === "string" && child.startsWith(SCHEMA_REF)) {
      refs.add(child.slice(SCHEMA_REF.length));
    } else {
      collectRefs(child, refs);
    }
  }
}

type Document = { paths?: unknown; components?: { schemas?: Record<string, unknown> } };

/**
 * Keeps only the schemas a document's paths reference, directly or through other schemas. Zod's
 * global registry is shared by both scopes; without this, the public document would show the shape
 * of every internal schema.
 */
export function pruneUnusedSchemas<D extends Document>(document: D): D {
  const schemas = document.components?.schemas;
  if (!schemas) return document;

  const used = new Set<string>();
  collectRefs(document.paths, used);
  // The set grows while it is iterated, so schemas referenced by used schemas are visited too.
  for (const name of used) collectRefs(schemas[name], used);

  return {
    ...document,
    components: {
      ...document.components,
      schemas: Object.fromEntries(Object.entries(schemas).filter(([name]) => used.has(name))),
    },
  };
}
