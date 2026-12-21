import { defineConfig } from "@playwright/test";
import {
  API_URL,
  DASHBOARD_URL,
  MAILPIT_SMTP_PORT,
  MONGO_URL,
  REDIS_URL,
  WEBSITE_URL,
} from "./src/environment.ts";

const portOf = (url: string) => new URL(url).port;
const app = (name: string) => `../${name}`;
/** Never reuse a server: it could be an older build. A busy port fails the run instead. */
const server = { reuseExistingServer: false, timeout: 30_000, stdout: "pipe" } as const;

/** The reference devices of docs/app.md. Scale 1 keeps the screenshots small and fast. */
const phoneOrTablet = { deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const desktop = { deviceScaleFactor: 1 };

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
  },
  projects: [
    { name: "iphone", use: { viewport: { width: 402, height: 874 }, ...phoneOrTablet } },
    { name: "ipad", use: { viewport: { width: 820, height: 1180 }, ...phoneOrTablet } },
    { name: "macbook", use: { viewport: { width: 1470, height: 956 }, ...desktop } },
    { name: "4k", use: { viewport: { width: 3840, height: 2160 }, ...desktop } },
  ],
  webServer: [
    {
      ...server,
      name: "api",
      cwd: app("api"),
      command: "node dist/server.js",
      url: `${API_URL}/health`,
      // Lets the API close its connections, as in production.
      gracefulShutdown: { signal: "SIGTERM", timeout: 5_000 },
      env: {
        NODE_ENV: "production",
        HOST: "127.0.0.1",
        PORT: portOf(API_URL),
        SERVER_URL: API_URL,
        DASHBOARD_URL,
        WEBSITE_URL,
        LOG_LEVEL: "warn",
        MONGO_URL,
        MONGO_DATABASE: "jannegoebel-e2e",
        REDIS_URL,
        BETTER_AUTH_SECRET: "e2e-secret-that-is-long-enough-for-better-auth",
        MAIL_HOST: "127.0.0.1",
        MAIL_PORT: String(MAILPIT_SMTP_PORT),
        MAIL_FROM: "info@example.test",
      },
    },
    {
      ...server,
      name: "website",
      cwd: app("web"),
      command: "node server.ts",
      url: `${WEBSITE_URL}/health`,
      env: { HOST: "127.0.0.1", PORT: portOf(WEBSITE_URL), API_URL, WEBSITE_URL },
    },
    {
      ...server,
      name: "dashboard",
      cwd: app("dashboard"),
      command: `pnpm exec vite preview --port ${portOf(DASHBOARD_URL)}`,
      url: `${DASHBOARD_URL}/config.js`,
      env: { API_URL, WEBSITE_URL },
    },
  ],
});
