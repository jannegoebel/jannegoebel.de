import { readFile } from "node:fs/promises";
import { pino } from "pino";
import t from "tap";
import { createApplication } from "../src/app.ts";
import type { Access } from "../src/http/access.ts";
import { renderOpenApiDocuments } from "../src/http/openapi.ts";
import { testEnvironment } from "./helpers/environment.ts";

/**
 * The rules every documented route follows, so the generated clients of dashboard and website
 * and the public reference stay complete.
 */

type Schema = Record<string, any>;

/** Schemas both documents may contain. Everything else in the public document is `Public…`. */
const SHARED_SCHEMAS = new Set(["ErrorIssue"]);
const REQUIRED_ERROR_STATUSES = ["400", "500"];
const METHODS = new Set(["get", "put", "post", "delete", "patch"]);
const ACCESS: Access[] = ["anonymous", "user", "consumer"];
/** Field names that hold a secret; no public response may have one, not even masked. */
const SECRET_FIELD = /secret|token|password|api_?key/i;

const app = await createApplication({
  environment: testEnvironment(),
  logger: pino({ level: "silent" }),
  connectInfrastructure: false,
});
t.teardown(() => app.close());

const rendered = await renderOpenApiDocuments(app);

function jsonSchema(content: Schema | undefined): Schema | undefined {
  return content?.["application/json"]?.schema;
}

/** A named schema, `null`, a list of a named schema, or a named schema or `null`. */
function isNamed(schema: Schema | undefined): boolean {
  if (!schema) return false;
  if (schema.$ref || schema.type === "null") return true;
  if (Array.isArray(schema.anyOf)) return schema.anyOf.every((option: Schema) => isNamed(option));
  return schema.type === "array" && Boolean(schema.items?.$ref);
}

for (const [name, content] of Object.entries(rendered)) {
  const document = JSON.parse(content);
  const declaredTags = new Set<string>(document.tags.map((tag: { name: string }) => tag.name));
  const operationIds = new Set<string>();

  t.test(`${name} document`, async (t) => {
    t.ok(Object.keys(document.paths).length > 0, "has routes");

    for (const [path, item] of Object.entries<Schema>(document.paths)) {
      for (const [method, operation] of Object.entries<Schema>(item)) {
        if (!METHODS.has(method)) continue;
        const route = `${method.toUpperCase()} ${path}`;

        t.test(route, async (t) => {
          t.match(operation.operationId, /^[a-z][A-Za-z]+$/, "operationId in camelCase");
          t.notOk(operationIds.has(operation.operationId), "operationId is unique");
          operationIds.add(operation.operationId);

          t.ok(operation.tags?.length, "has a tag");
          for (const tag of operation.tags ?? [])
            t.ok(declaredTags.has(tag), `tag ${tag} is declared`);
          t.ok(operation.summary?.trim(), "has a summary");

          const access = operation["x-access"];
          t.ok(ACCESS.includes(access), "declares config.access");
          if (name === "public") t.not(access, "user", "public routes need no session");
          else t.not(access, "consumer", "internal routes are not for API keys");

          if (operation.requestBody) {
            t.ok(
              isNamed(jsonSchema(operation.requestBody.content)),
              "request body is a named schema",
            );
          }

          const statuses = Object.keys(operation.responses);
          const successes = statuses.filter((status) => status.startsWith("2"));
          t.equal(successes.length, 1, "has one success response");
          const success = jsonSchema(operation.responses[successes[0]!]?.content);
          t.same(success?.properties?.ok?.enum, [true], "success uses the envelope");
          t.ok(isNamed(success?.properties?.data), "success data is a named schema");

          for (const status of REQUIRED_ERROR_STATUSES) {
            t.ok(statuses.includes(status), `declares the default ${status} errors`);
          }
          const errorCodes = (status: string): string[] =>
            jsonSchema(operation.responses[status]?.content)?.properties?.message?.enum ?? [];
          for (const status of statuses.filter((code) => /^[45]/.test(code))) {
            const error = jsonSchema(operation.responses[status].content);
            t.same(error?.properties?.ok?.enum, [false], `${status} uses the envelope`);
            t.ok(errorCodes(status).length, `${status} declares its error codes`);
          }
          if (access === "consumer") {
            t.ok(errorCodes("401").includes("api_key_invalid"), "declares api_key_invalid");
            t.ok(errorCodes("429").includes("rate_limited"), "declares rate_limited");
          }
          if (access === "user") {
            t.ok(errorCodes("401").includes("unauthorized"), "declares unauthorized");
            // Changes with the session cookie must come from the dashboard.
            if (method !== "get")
              t.ok(errorCodes("403").includes("forbidden"), "declares forbidden");
          }
        });
      }
    }
  });
}

t.test("the public document contains no internal schemas", async (t) => {
  const schemas = Object.keys(JSON.parse(rendered.public).components?.schemas ?? {});
  for (const schema of schemas) {
    t.ok(
      SHARED_SCHEMAS.has(schema) || schema.startsWith("Public"),
      `${schema} is public or shared`,
    );
  }
});

/** Every property name a schema can have, following `$ref`s, unions and arrays. */
function propertyNames(
  schema: Schema | undefined,
  components: Schema,
  seen = new Set<string>(),
): string[] {
  if (!schema) return [];
  if (schema.$ref) {
    const name = schema.$ref.split("/").at(-1);
    if (seen.has(name)) return [];
    seen.add(name);
    return propertyNames(components[name], components, seen);
  }
  const nested = [
    ...Object.values<Schema>(schema.properties ?? {}),
    ...(schema.anyOf ?? []),
    ...(schema.oneOf ?? []),
    ...(schema.allOf ?? []),
    ...(schema.items ? [schema.items] : []),
  ];
  return [
    ...Object.keys(schema.properties ?? {}),
    ...nested.flatMap((each) => propertyNames(each, components, seen)),
  ];
}

t.test("no public response has a field for a secret", async (t) => {
  const document = JSON.parse(rendered.public);
  const names = Object.values<Schema>(document.paths)
    .flatMap((item) => Object.values<Schema>(item))
    .flatMap((operation) => Object.values<Schema>(operation.responses ?? {}))
    .flatMap((response) =>
      propertyNames(jsonSchema(response.content), document.components.schemas),
    );
  t.ok(names.includes("version"), "the responses were found");
  t.same(
    names.filter((name) => SECRET_FIELD.test(name)),
    [],
  );
});

t.test("the committed documents are up to date", async (t) => {
  for (const [name, content] of Object.entries(rendered)) {
    const committed = await readFile(`openapi/${name}.json`, "utf8").catch(() => "");
    t.ok(
      committed === content,
      `openapi/${name}.json is current; run pnpm --filter api openapi:export`,
    );
  }
});
