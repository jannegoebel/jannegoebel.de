import t from "tap";
import { z } from "zod";
import { defineErrors } from "../../src/errors/app-error.ts";
import { CoreError } from "../../src/errors/core-errors.ts";
import {
  ErrorResultSchemaOf,
  errorResponses,
  ResultSchemaOf,
  success,
} from "../../src/schemas/result.ts";

t.test("ResultSchemaOf and success", async (t) => {
  const schema = ResultSchemaOf(z.object({ id: z.string() }));

  t.same(schema.parse(success({ id: "a" })), { ok: true, message: "ok", data: { id: "a" } });
  t.same(success(null, "page_created"), { ok: true, message: "page_created", data: null });
  t.notOk(schema.safeParse({ ok: false, message: "ok", data: { id: "a" } }).success);
});

t.test("ErrorResultSchemaOf accepts only its codes", async (t) => {
  const schema = ErrorResultSchemaOf("not_found", "conflict");

  t.ok(schema.safeParse({ ok: false, message: "not_found", data: null }).success);
  t.ok(
    schema.safeParse({
      ok: false,
      message: "conflict",
      data: null,
      issues: [{ path: "a", code: "b" }],
    }).success,
  );
  t.notOk(schema.safeParse({ ok: false, message: "forbidden", data: null }).success);
});

t.test("errorResponses groups codes by status and includes the defaults", async (t) => {
  const PageError = defineErrors({ page_not_found: 404, page_incomplete: 400 });
  const responses = errorResponses(
    PageError.definitions,
    CoreError.only("not_found", "validation_failed"),
  );

  t.same(Object.keys(responses), ["400", "404", "500"]);
  t.same(responses[400]?.shape.message.options, [
    "validation_failed",
    "bad_request",
    "page_incomplete",
  ]);
  t.same(responses[404]?.shape.message.options, ["page_not_found", "not_found"]);
  t.same(responses[500]?.shape.message.options, ["internal_server_error"]);
  t.same(Object.keys(errorResponses()), ["400", "500"]);
});
