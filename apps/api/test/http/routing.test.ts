import t from "tap";
import { z } from "zod";
import { consumerHeaders } from "../helpers/api-key.ts";
import { buildTestApp } from "../helpers/app.ts";
import { signedIn } from "../helpers/auth.ts";

t.test("unknown routes answer not_found in and outside the scopes", async (t) => {
  const app = await buildTestApp(t);

  for (const url of [
    "/nowhere",
    "/internal/v1/nowhere",
    "/public/v1/nowhere",
    "/internal/v2/status",
    "/public/v2/status",
  ]) {
    const response = await app.inject({ url });
    t.equal(response.statusCode, 404, url);
    t.same(response.json(), { ok: false, message: "not_found", data: null }, url);
  }
});

t.test("a known path with another method answers not_found", async (t) => {
  const app = await buildTestApp(t);
  const response = await app.inject({ method: "DELETE", url: "/internal/v1/status" });

  t.equal(response.statusCode, 404);
  t.equal(response.json().message, "not_found");
});

t.test("trailing slashes are ignored", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const headers = { cookie, ...(await consumerHeaders(app)) };
  for (const url of ["/internal/v1/status/", "/public/v1/status/"]) {
    t.equal((await app.inject({ url, headers })).statusCode, 200, url);
  }
});

t.test("request validation answers validation_failed with issues", async (t) => {
  const app = await buildTestApp(t);
  app.post(
    "/echo",
    {
      config: { access: "anonymous" },
      schema: {
        body: z.object({ slug: z.string().min(1), level: z.number().int().max(4) }),
      },
    },
    async (request) => request.body,
  );

  const response = await app.inject({
    method: "POST",
    url: "/echo",
    payload: { slug: "", level: 5 },
  });
  t.equal(response.statusCode, 400);
  t.same(response.json(), {
    ok: false,
    message: "validation_failed",
    data: null,
    issues: [
      { path: "slug", code: "too_small" },
      { path: "level", code: "too_big" },
    ],
  });

  const valid = await app.inject({
    method: "POST",
    url: "/echo",
    payload: { slug: "projekte", level: 2 },
  });
  t.same(valid.json(), { slug: "projekte", level: 2 });
});

t.test("a body over 1 MiB answers payload_too_large", async (t) => {
  const app = await buildTestApp(t);
  app.post("/echo", { config: { access: "anonymous" } }, async () => ({}));

  const fits = await app.inject({
    method: "POST",
    url: "/echo",
    payload: { text: "x".repeat(1000) },
  });
  t.equal(fits.statusCode, 200);

  const response = await app.inject({
    method: "POST",
    url: "/echo",
    payload: { text: "x".repeat(1024 * 1024) },
  });
  t.equal(response.statusCode, 413);
  t.equal(response.json().message, "payload_too_large");
});
