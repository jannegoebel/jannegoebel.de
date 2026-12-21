import Fastify from "fastify";
import t from "tap";
import { corsPlugin } from "../../src/http/cors.ts";

async function buildApp() {
  const app = Fastify();
  await app.register(corsPlugin, {
    dashboardUrl: "http://127.0.0.1:5110/app",
    exceptPrefix: "/public",
  });
  for (const url of ["/", "/public/v1/status", "/publications"]) {
    app.get(url, async () => ({ ok: true }));
  }
  t.teardown(() => app.close());
  return app;
}

t.test("allows the dashboard origin with credentials", async (t) => {
  const app = await buildApp();
  const preflight = await app.inject({
    method: "OPTIONS",
    url: "/",
    headers: {
      origin: "http://127.0.0.1:5110",
      "access-control-request-method": "PATCH",
      "access-control-request-headers": "content-type",
    },
  });

  t.equal(preflight.statusCode, 204);
  t.equal(preflight.headers["access-control-allow-origin"], "http://127.0.0.1:5110");
  t.equal(preflight.headers["access-control-allow-credentials"], "true");
  t.match(preflight.headers["access-control-allow-methods"], /PATCH/);

  const response = await app.inject({ url: "/", headers: { origin: "http://127.0.0.1:5110" } });
  t.equal(
    response.headers["access-control-expose-headers"],
    "x-request-id, Retry-After, X-Retry-After",
  );
});

t.test("allows no other origin", async (t) => {
  const app = await buildApp();
  const response = await app.inject({ url: "/", headers: { origin: "https://evil.example" } });

  t.notOk(response.headers["access-control-allow-origin"]);
});

t.test("the public API has no CORS, not even for the dashboard", async (t) => {
  const app = await buildApp();
  const origin = "http://127.0.0.1:5110";
  const response = await app.inject({ url: "/public/v1/status", headers: { origin } });
  const preflight = await app.inject({
    method: "OPTIONS",
    url: "/public/v1/status",
    headers: { origin, "access-control-request-method": "GET" },
  });

  t.equal(response.statusCode, 200);
  for (const { headers } of [response, preflight]) {
    t.same(
      Object.keys(headers).filter((name) => name.startsWith("access-control-")),
      [],
    );
  }
  const similar = await app.inject({ url: "/publications", headers: { origin } });
  t.equal(similar.headers["access-control-allow-origin"], origin, "only the whole path segment");
});
