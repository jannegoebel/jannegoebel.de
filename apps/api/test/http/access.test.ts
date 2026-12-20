import Fastify from "fastify";
import t from "tap";
import { accessDeclarationPlugin } from "../../src/http/access.ts";

async function buildApp() {
  const app = Fastify();
  await app.register(accessDeclarationPlugin);
  t.teardown(() => app.close());
  return app;
}

t.test("accepts routes that declare access", async (t) => {
  const app = await buildApp();
  app.get("/a", { config: { access: "anonymous" } }, async () => "a");
  app.get("/b", { config: { access: "user" } }, async () => "b");
  app.get("/c", { config: { access: "consumer" } }, async () => "c");
  await app.ready();
  t.equal((await app.inject({ url: "/b" })).body, "b");
});

t.test("skips hidden routes", async (t) => {
  const app = await buildApp();
  app.get("/hidden", { schema: { hide: true } }, async () => "hidden");
  await app.ready();
  t.pass();
});

t.test("fails the start for a route without access", async (t) => {
  const app = await buildApp();
  t.throws(() => app.get("/open", async () => "open"), {
    message: "Route GET /open must declare config.access",
  });
  t.throws(() => app.route({ method: ["PUT", "PATCH"], url: "/both", handler: async () => "" }), {
    message: "Route PUT,PATCH /both must declare config.access",
  });
});
