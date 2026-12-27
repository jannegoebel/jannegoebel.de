import { defineConfig } from "@playwright/test";
import {
  API_LOG,
  API_URL,
  DASHBOARD_URL,
  E2E_API_KEY,
  E2E_BIRTH_DATE,
  E2E_PURGE_SECRET,
  MAILPIT_SMTP_PORT,
  MONGO_URL,
  REDIS_URL,
  S3_URL,
  SIGNED_IN,
  SUBSTITUTE_URL,
  WEBSITE_URL,
  WORKER_URL,
} from "./src/environment.ts";

const portOf = (url: string) => new URL(url).port;
const app = (name: string) => `../${name}`;
/** Never reuse a server: it could be an older build. A busy port fails the run instead. */
const server = { reuseExistingServer: false, timeout: 30_000, stdout: "pipe" } as const;

/** The reference devices of docs/app.md. Scale 1 keeps the screenshots small and fast. */
const phoneOrTablet = { deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const desktop = { deviceScaleFactor: 1 };

/** API and worker share their environment, as in production. */
const backend = {
  NODE_ENV: "production",
  HOST: "127.0.0.1",
  SERVER_URL: API_URL,
  DASHBOARD_URL,
  WEBSITE_URL,
  LOG_LEVEL: "warn",
  // Each test is a client of its own through X-Forwarded-For, so the limits per IP stay on.
  TRUST_PROXY: "true",
  MONGO_URL,
  MONGO_DATABASE: "jannegoebel-e2e",
  REDIS_URL,
  BETTER_AUTH_SECRET: "e2e-secret-that-is-long-enough-for-better-auth",
  WEBSITE_PURGE_SECRET: E2E_PURGE_SECRET,
  MAIL_HOST: "127.0.0.1",
  MAIL_PORT: String(MAILPIT_SMTP_PORT),
  MAIL_FROM: "info@example.test",
  S3_ENDPOINT: S3_URL,
  S3_REGION: "us-east-1",
  S3_BUCKET: "jannegoebel",
  S3_ACCESS_KEY_ID: "jannegoebel-e2e",
  S3_SECRET_ACCESS_KEY: "jannegoebel-e2e-secret",
  S3_PUBLIC_URL: `${S3_URL}/jannegoebel`,
  S3_PREFIX: "e2e",
  S3_FORCE_PATH_STYLE: "true",
  PHOTON_URL: `${SUBSTITUTE_URL}/photon`,
  // The /dev pages of dashboard and website, which the e2e tests use; never in real production.
  DEV_ROUTES: "true",
  // Only allowed with the dev routes.
  E2E_API_KEY,
};

/** Signed in as the one User, after the setup project made the session. */
const signedIn = { dependencies: ["setup"], use: { storageState: SIGNED_IN } };
/** Tests that change the one User run alone, after all others. */
const DEVICES = ["iphone", "ipad", "macbook", "4k"];

// `pnpm e2e` at the root starts the services and builds the apps before this runs.
export default defineConfig({
  testDir: "tests",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: [
    ["list"],
    ["html", { open: "never" }],
    // Marks failed tests in the pull request.
    ...(process.env.CI ? [["github"] as const] : []),
  ],
  use: {
    locale: "de-DE",
    timezoneId: "Europe/Berlin",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Shorter than a test's 30 s: one that hangs still deletes what it made, for the tests after it.
    actionTimeout: 10_000,
  },
  projects: [
    // Sets the User up through the API and signs in on the page, once for every project.
    { name: "setup", testMatch: /\.setup\.ts$/, use: desktop },
    ...(
      [
        ["iphone", { viewport: { width: 402, height: 874 }, ...phoneOrTablet }],
        ["ipad", { viewport: { width: 820, height: 1180 }, ...phoneOrTablet }],
        ["macbook", { viewport: { width: 1470, height: 956 }, ...desktop }],
        ["4k", { viewport: { width: 3840, height: 2160 }, ...desktop }],
      ] as const
    ).map(([name, device]) => ({
      name,
      testIgnore: /user\//,
      ...signedIn,
      use: { ...device, ...signedIn.use },
    })),
    {
      name: "user",
      testMatch: /user\/.*\.spec\.ts$/,
      // One test at a time: they all change the same account.
      fullyParallel: false,
      workers: 1,
      dependencies: ["setup", ...DEVICES],
      use: { viewport: { width: 1470, height: 956 }, ...desktop, storageState: SIGNED_IN },
    },
  ],
  webServer: [
    {
      ...server,
      name: "substitute",
      command: "node src/substitute-server.ts",
      url: `${SUBSTITUTE_URL}/health`,
    },
    {
      ...server,
      name: "api",
      cwd: app("api"),
      // A copy of the log for the setup project, which reads the setup code from it.
      command: `node dist/server.js | tee ${API_LOG}`,
      url: `${API_URL}/health`,
      // Lets the API close its connections, as in production.
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
      env: { ...backend, PORT: portOf(API_URL) },
    },
    {
      ...server,
      name: "worker",
      cwd: app("api"),
      command: "node dist/worker.js",
      url: `${WORKER_URL}/health`,
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
      env: { ...backend, WORKER_PORT: portOf(WORKER_URL) },
    },
    {
      ...server,
      name: "website",
      cwd: app("web"),
      command: "node server.ts",
      url: `${WEBSITE_URL}/health`,
      env: {
        HOST: "127.0.0.1",
        PORT: portOf(WEBSITE_URL),
        API_URL,
        WEBSITE_URL,
        API_KEY: E2E_API_KEY,
        WEBSITE_PURGE_SECRET: E2E_PURGE_SECRET,
        BIRTH_DATE: E2E_BIRTH_DATE,
        DEV_ROUTES: "true",
      },
    },
    {
      ...server,
      name: "dashboard",
      cwd: app("dashboard"),
      command: `pnpm exec vite preview --port ${portOf(DASHBOARD_URL)}`,
      url: `${DASHBOARD_URL}/config.js`,
      env: { API_URL, WEBSITE_URL, DEV_ROUTES: "true" },
    },
  ],
});
