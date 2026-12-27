import { tmpdir } from "node:os";
import { join } from "node:path";

/** Where the tested apps and services listen; next to the development ports, never on them. */
export const API_URL = "http://127.0.0.1:4111";
export const DASHBOARD_URL = "http://127.0.0.1:5111";
export const WEBSITE_URL = "http://127.0.0.1:4311";
export const MAILPIT_URL = "http://127.0.0.1:8127";
export const MAILPIT_SMTP_PORT = 1127;
export const MONGO_URL = "mongodb://127.0.0.1:27119/?replicaSet=rs0";
export const REDIS_URL = "redis://127.0.0.1:6481/0";
export const WORKER_URL = "http://127.0.0.1:4113";
/** Stands in for the services on the internet (src/substitute-server.ts). */
export const SUBSTITUTE_URL = "http://127.0.0.1:4114";
/** The S3 service of compose.e2e.yml, with the bucket its init container prepares. */
export const S3_URL = "http://127.0.0.1:9119";

/** The website's key for the public API; the e2e API sets it up at every start. */
export const E2E_API_KEY = "jg_e2e-website-key-only-for-the-tests-00000000";

/** Signs the worker's purge calls; API, worker and website share it. */
export const E2E_PURGE_SECRET = "e2e-purge-secret-that-is-long-enough";

/** Made up, so the tests know the age on the home page. */
export const E2E_BIRTH_DATE = "2000-02-29";

/** The API's log, copied to a file: the setup code is only there. */
export const API_LOG = join(tmpdir(), "jannegoebel-e2e-api.log");
/** The session of the one User, made by the setup project and used by the others. */
export const SIGNED_IN = join(import.meta.dirname, "../.auth/user.json");

/** The one User, set up before every run. */
export const E2E_USER = {
  name: "Janne Göbel",
  username: "janne",
  email: "janne@e2e.example",
  password: "the e2e password",
  language: "de",
} as const;
