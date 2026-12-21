import t from "tap";
import { pruneUnusedSchemas } from "../../src/http/prune-schemas.ts";

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

t.test("keeps schemas referenced directly or through other schemas", async (t) => {
  const document = {
    paths: { "/a": { get: { responses: { 200: { schema: { items: [ref("Page")] } } } } } },
    components: {
      securitySchemes: { key: {} },
      schemas: {
        Page: { properties: { cover: ref("Media") } },
        Media: { properties: { url: { type: "string" } } },
        Secret: { properties: { token: { type: "string" } } },
      },
    },
  };

  const pruned = pruneUnusedSchemas(document);
  t.same(Object.keys(pruned.components.schemas), ["Page", "Media"]);
  t.same(pruned.components.securitySchemes, { key: {} });
  t.same(Object.keys(document.components.schemas), ["Page", "Media", "Secret"], "input untouched");
});

t.test("ignores references outside components", async (t) => {
  const pruned = pruneUnusedSchemas({
    paths: { "/a": { $ref: "#/paths/~1b", other: ref("Kept") } },
    components: { schemas: { Kept: {}, Dropped: {} } },
  });
  t.same(Object.keys(pruned.components.schemas), ["Kept"]);
});

t.test("returns documents without schemas unchanged", async (t) => {
  const document = { paths: {} };
  t.equal(pruneUnusedSchemas(document), document);
});
