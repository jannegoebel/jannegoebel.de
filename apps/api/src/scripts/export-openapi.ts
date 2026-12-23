import { mkdir, writeFile } from "node:fs/promises";
import { pino } from "pino";
import { createApplication } from "../app.ts";
import { loadEnvironment } from "../config/environment.ts";
import { renderOpenApiDocuments } from "../http/openapi.ts";

// The documents do not depend on the environment, so placeholders keep the export reproducible.
const environment = loadEnvironment({
  NODE_ENV: "production",
  SERVER_URL: "http://127.0.0.1:4110",
  DASHBOARD_URL: "http://127.0.0.1:5110",
  WEBSITE_URL: "http://127.0.0.1:4310",
  MONGO_URL: "mongodb://127.0.0.1:1",
  MONGO_DATABASE: "openapi-export",
  REDIS_URL: "redis://127.0.0.1:1",
  BETTER_AUTH_SECRET: "openapi-export-placeholder-secret-32chars",
  WEBSITE_PURGE_SECRET: "openapi-export-placeholder-secret-32chars",
  MAIL_HOST: "127.0.0.1",
  MAIL_PORT: "1",
  MAIL_FROM: "openapi-export@example.com",
  S3_ENDPOINT: "http://127.0.0.1:1",
  S3_REGION: "us-east-1",
  S3_BUCKET: "openapi-export",
  S3_ACCESS_KEY_ID: "openapi-export",
  S3_SECRET_ACCESS_KEY: "openapi-export",
  S3_PUBLIC_URL: "http://127.0.0.1:1/openapi-export",
  S3_PREFIX: "openapi-export",
  // The dashboard and website clients need the routes of their /dev pages too.
  DEV_ROUTES: "true",
  GIT_COMMIT: "0000000",
});

const app = await createApplication({
  environment,
  logger: pino({ level: "silent" }),
  connectInfrastructure: false,
});

try {
  await mkdir("openapi", { recursive: true });
  for (const [name, content] of Object.entries(await renderOpenApiDocuments(app))) {
    await writeFile(`openapi/${name}.json`, content);
    console.info(`openapi/${name}.json`);
  }
} finally {
  await app.close();
}
