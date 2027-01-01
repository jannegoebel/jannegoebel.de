import Fastify from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
  type ZodTypeProvider,
} from "fastify-type-provider-zod";
import { pino } from "pino";
import t from "tap";
import { createApplication } from "../../src/app.ts";
import { CONTRACT_VERSION, documentationPlugin } from "../../src/http/documentation.ts";
import { renderOpenApiDocuments } from "../../src/http/openapi.ts";
import { testEnvironment } from "../helpers/environment.ts";

const app = await createApplication({
  environment: testEnvironment(),
  logger: pino({ level: "silent" }),
  connectInfrastructure: false,
});
t.teardown(() => app.close());

const documents = await renderOpenApiDocuments(app);
const internal = JSON.parse(documents.internal);
const publicDocument = JSON.parse(documents.public);

t.test("serves the Scalar reference for each scope without fonts from a CDN", async (t) => {
  for (const url of ["/internal/docs", "/public/docs"]) {
    const response = await app.inject({ url: `${url}/` });
    t.equal(response.statusCode, 200, url);
    t.match(response.headers["content-type"], /text\/html/, url);
    t.notMatch(response.body, /fonts\.scalar\.com/, url);
  }
});

t.test("each document has only its own routes, without docs and health", async (t) => {
  const internalPaths = Object.keys(internal.paths);
  t.ok(internalPaths.includes("/internal/v1/status"));
  t.same(
    internalPaths.filter((path) => !path.startsWith("/internal/v1/")),
    [],
  );
  t.same(Object.keys(publicDocument.paths).sort(), [
    "/public/v1/contact",
    "/public/v1/dev/image",
    "/public/v1/landmarks",
    "/public/v1/legal-pages/{key}",
    "/public/v1/navigation",
    "/public/v1/profile-images",
    "/public/v1/quiz/questions",
    "/public/v1/resolve",
    "/public/v1/resume",
    "/public/v1/sitemap",
    "/public/v1/status",
  ]);
  t.equal(internal.info.title, "jannegoebel.de Internal API");
  t.equal(publicDocument.info.title, "jannegoebel.de Public API");
});

t.test("documents carry the contract version, not the platform version", async (t) => {
  t.equal(internal.info.version, CONTRACT_VERSION);
  t.equal(publicDocument.info.version, CONTRACT_VERSION);
});

t.test("the public document has no internal schemas", async (t) => {
  t.same(Object.keys(publicDocument.components.schemas).sort(), [
    "ErrorIssue",
    "PublicAlternates",
    "PublicBlock",
    "PublicCard",
    "PublicCollection",
    "PublicContact",
    "PublicDevImage",
    "PublicFilter",
    "PublicIcon",
    "PublicImage",
    "PublicLandmarks",
    "PublicLegalPage",
    "PublicLocation",
    "PublicNavigation",
    "PublicPage",
    "PublicProfileImages",
    "PublicProperty",
    "PublicQuizQuestions",
    "PublicResolved",
    "PublicResume",
    "PublicSitemap",
    "PublicStatus",
  ]);
  t.ok("InternalStatus" in internal.components.schemas, "the internal ones are where they belong");
});

t.test("shows who may call a route", async (t) => {
  const bare = Fastify().withTypeProvider<ZodTypeProvider>();
  t.teardown(() => bare.close());
  bare.setValidatorCompiler(validatorCompiler);
  bare.setSerializerCompiler(serializerCompiler);
  await bare.register(documentationPlugin, { title: "Test", description: "Test", tags: [] });
  bare.get("/pages", { config: { access: "user" } }, async () => "");
  bare.get("/always", { config: { access: "anonymous" } }, async () => "");
  await bare.ready();

  const paths = bare.swagger().paths as Record<string, { get: Record<string, unknown> }>;
  t.equal(paths["/pages"]!.get["x-access"], "user");
  t.equal(paths["/always"]!.get["x-access"], "anonymous");
});

t.test("rendering fails when a document is missing", async (t) => {
  const bare = Fastify();
  t.teardown(() => bare.close());
  await t.rejects(renderOpenApiDocuments(bare), {
    message: "Could not read the internal OpenAPI document (404)",
  });
});
