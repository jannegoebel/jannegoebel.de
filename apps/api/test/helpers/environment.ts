import type { SmtpEnvironment } from "../../src/config/environment.ts";

/** Redis from docker-compose.dev.yml; override with TEST_REDIS_URL. */
export const TEST_REDIS_URL = process.env.TEST_REDIS_URL ?? "redis://127.0.0.1:6480/0";

/** The S3 service from docker-compose.dev.yml; override with TEST_S3_URL. */
export const TEST_S3 = {
  endpoint: process.env.TEST_S3_URL ?? "http://127.0.0.1:9118",
  region: "us-east-1",
  accessKeyId: "jannegoebel-dev",
  secretAccessKey: "jannegoebel-dev-secret",
} as const;

/** A valid environment pointing at addresses where nothing listens. */
export function testEnvironment(overrides: Partial<SmtpEnvironment> = {}): SmtpEnvironment {
  return Object.freeze({
    NODE_ENV: "test",
    HOST: "127.0.0.1",
    PORT: 4110,
    WORKER_PORT: 4112,
    SERVER_URL: "http://127.0.0.1:4110",
    DASHBOARD_URL: "http://127.0.0.1:5110",
    WEBSITE_URL: "http://127.0.0.1:4310",
    LOG_LEVEL: "silent",
    TRUST_PROXY: false,
    MONGO_URL: "mongodb://127.0.0.1:1/?serverSelectionTimeoutMS=200",
    MONGO_DATABASE: "jannegoebel-test",
    REDIS_URL: "redis://127.0.0.1:1",
    BETTER_AUTH_SECRET: "test-secret-that-is-long-enough-for-better-auth",
    WEBSITE_PURGE_SECRET: "test-purge-secret-that-is-long-enough",
    MAIL_TRANSPORT: "smtp",
    MAIL_HOST: "127.0.0.1",
    MAIL_PORT: 1,
    MAIL_SECURE: false,
    MAIL_FROM: "info@example.test",
    S3_FORCE_PATH_STYLE: false,
    // Nothing listens there, so no test reaches the real one; `fakePhoton` stands in.
    PHOTON_URL: "http://127.0.0.1:1",
    ...overrides,
  });
}
