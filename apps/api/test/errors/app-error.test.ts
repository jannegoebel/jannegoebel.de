import t from "tap";
import { AppError, defineErrors } from "../../src/errors/app-error.ts";

t.test("AppError carries code, status, cause and issues", async (t) => {
  const cause = new Error("root");
  const error = new AppError("slug_taken", 409, {
    cause,
    issues: [{ path: "slug", code: "slug_taken" }],
  });

  t.ok(error instanceof Error);
  t.equal(error.name, "AppError");
  t.equal(error.message, "slug_taken");
  t.equal(error.code, "slug_taken");
  t.equal(error.statusCode, 409);
  t.equal(error.cause, cause);
  t.same(error.issues, [{ path: "slug", code: "slug_taken" }]);
  t.notOk("issues" in new AppError("conflict", 409), "no issues key without issues");
  t.notOk("headers" in new AppError("conflict", 409), "no headers key without headers");
  t.same(new AppError("rate_limited", 429, { headers: { "retry-after": "30" } }).headers, {
    "retry-after": "30",
  });
});

t.test("defineErrors", async (t) => {
  const PageError = defineErrors({ page_not_found: 404, slug_taken: 409 });

  const error = PageError("slug_taken");
  t.equal(error.code, "slug_taken");
  t.equal(error.statusCode, 409);
  t.same(PageError.definitions, { page_not_found: 404, slug_taken: 409 });
  t.same(PageError.only("page_not_found"), { page_not_found: 404 });
  t.ok(Object.isFrozen(PageError.definitions));
  t.ok(Object.isFrozen(PageError.only("page_not_found")));
});
