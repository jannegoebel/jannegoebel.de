import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { Writable } from "node:stream";
import t from "tap";
import { z } from "zod";
import { CoreError } from "../../src/errors/core-errors.ts";
import { errorHandlerPlugin } from "../../src/errors/error-handler.ts";
import { errorResponses, ResultSchemaOf } from "../../src/schemas/result.ts";

type LogLine = Record<string, any>;

async function buildApp() {
  const lines: LogLine[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      lines.push(JSON.parse(chunk.toString()));
      callback();
    },
  });

  const app = Fastify({
    logger: { level: "info", stream },
    bodyLimit: 64,
  }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(errorHandlerPlugin);

  app.get("/core/:code", async (request) => {
    throw CoreError((request.params as { code: keyof typeof CoreError.definitions }).code);
  });
  app.post(
    "/pages",
    {
      schema: {
        querystring: z.object({ draft: z.enum(["true", "false"]).optional() }),
        body: z.object({
          title: z.string().min(1),
          blocks: z.array(z.object({ level: z.number().int().max(4, "level_out_of_range") })),
        }),
      },
    },
    async () => ({ ok: true }),
  );
  app.get(
    "/declared",
    { schema: { response: { 200: ResultSchemaOf(z.null()), ...errorResponses() } } },
    async () => {
      throw CoreError("conflict");
    },
  );
  app.get("/slow-down", async () => {
    throw CoreError("rate_limited", { headers: { "retry-after": "42" } });
  });
  app.get("/crash", async () => {
    throw new Error("connection to mongodb://root:hunter2@db failed");
  });
  app.get("/with-data", async () => {
    throw CoreError("conflict", { data: { current: 2 } });
  });
  app.get("/throws/:value", async (request) => {
    throw (request.params as { value: string }).value === "null" ? null : "a string";
  });
  app.get("/status/:status", async (request) => {
    const status = Number((request.params as { status: string }).status);
    throw Object.assign(new Error("from a plugin"), { statusCode: status });
  });

  t.teardown(() => app.close());
  return { app, lines };
}

t.test("answers every core code with its status", async (t) => {
  const { app } = await buildApp();

  for (const [code, status] of Object.entries(CoreError.definitions)) {
    const response = await app.inject({ url: `/core/${code}` });
    t.equal(response.statusCode, status, code);
    t.same(response.json(), { ok: false, message: code, data: null }, code);
  }
});

t.test("answers with the data an error brings", async (t) => {
  const { app } = await buildApp();
  const response = await app.inject({ url: "/with-data" });
  t.same(response.json(), { ok: false, message: "conflict", data: { current: 2 } });
});

t.test("maps zod issues to paths and codes", async (t) => {
  const { app } = await buildApp();
  const response = await app.inject({
    method: "POST",
    url: "/pages",
    payload: { title: "", blocks: [{ level: 5 }, { level: "2" }] },
  });

  t.equal(response.statusCode, 400);
  t.same(response.json(), {
    ok: false,
    message: "validation_failed",
    data: null,
    issues: [
      { path: "title", code: "too_small" },
      { path: "blocks.0.level", code: "level_out_of_range" },
      { path: "blocks.1.level", code: "invalid_type" },
    ],
  });
});

t.test("validates the querystring too", async (t) => {
  const { app } = await buildApp();
  const response = await app.inject({
    method: "POST",
    url: "/pages?draft=maybe",
    payload: { title: "a", blocks: [] },
  });

  t.equal(response.statusCode, 400);
  t.same(response.json().issues, [{ path: "draft", code: "invalid_value" }]);
});

t.test("answers not_found for unknown routes", async (t) => {
  const { app } = await buildApp();
  const response = await app.inject({ url: "/nowhere" });

  t.equal(response.statusCode, 404);
  t.same(response.json(), { ok: false, message: "not_found", data: null });
});

t.test("maps Fastify client errors", async (t) => {
  const { app } = await buildApp();

  const invalidJson = await app.inject({
    method: "POST",
    url: "/pages",
    headers: { "content-type": "application/json" },
    payload: "{",
  });
  t.equal(invalidJson.statusCode, 400);
  t.equal(invalidJson.json().message, "bad_request");

  const tooLarge = await app.inject({
    method: "POST",
    url: "/pages",
    payload: { title: "x".repeat(100), blocks: [] },
  });
  t.equal(tooLarge.statusCode, 413);
  t.equal(tooLarge.json().message, "payload_too_large");

  const mediaType = await app.inject({
    method: "POST",
    url: "/pages",
    headers: { "content-type": "text/csv" },
    payload: "a,b",
  });
  t.equal(mediaType.statusCode, 400);
  t.equal(mediaType.json().message, "bad_request");
});

t.test("maps client errors from plugins by status", async (t) => {
  const { app } = await buildApp();
  const expected: [number, string, number][] = [
    [401, "unauthorized", 401],
    [403, "forbidden", 403],
    [404, "not_found", 404],
    [429, "rate_limited", 429],
    [418, "bad_request", 400],
  ];

  for (const [status, code, answered] of expected) {
    const response = await app.inject({ url: `/status/${status}` });
    t.equal(response.statusCode, answered, String(status));
    t.equal(response.json().message, code, String(status));
  }
});

t.test("sends codes the route schema does not declare", async (t) => {
  const { app } = await buildApp();
  const response = await app.inject({ url: "/declared" });

  t.equal(response.statusCode, 409);
  t.same(response.json(), { ok: false, message: "conflict", data: null });
});

t.test("never leaks unknown error messages, but logs them", async (t) => {
  const { app, lines } = await buildApp();
  const response = await app.inject({ url: "/crash" });

  t.equal(response.statusCode, 500);
  t.same(response.json(), { ok: false, message: "internal_server_error", data: null });
  t.notMatch(response.body, /mongodb|hunter2/);

  const logged = lines.find((line) => line.code === "internal_server_error");
  t.equal(logged?.level, 50, "logged as error");
  t.match(logged?.err.message, /connection to mongodb/);
});

t.test("logs client errors as warnings without a stack", async (t) => {
  const { app, lines } = await buildApp();
  await app.inject({ method: "POST", url: "/pages", payload: { title: "", blocks: [] } });

  const logged = lines.find((line) => line.code === "validation_failed");
  t.equal(logged?.level, 40, "logged as warn");
  t.same(logged?.issues, [{ path: "title", code: "too_small" }]);
  t.notOk(logged?.err);
});

t.test("answers internal_server_error for thrown non-errors", async (t) => {
  const { app } = await buildApp();

  for (const value of ["null", "string"]) {
    const response = await app.inject({ url: `/throws/${value}` });
    t.equal(response.statusCode, 500, value);
    t.same(response.json(), { ok: false, message: "internal_server_error", data: null }, value);
  }
});

t.test("sends the error's headers, i.e. Retry-After", async (t) => {
  const { app } = await buildApp();
  const response = await app.inject({ url: "/slow-down" });

  t.equal(response.statusCode, 429);
  t.equal(response.headers["retry-after"], "42");
  t.same(response.json(), { ok: false, message: "rate_limited", data: null });
});
