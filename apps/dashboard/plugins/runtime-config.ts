import type { IncomingMessage, ServerResponse } from "node:http";
import { loadEnv, type Plugin, type ResolvedConfig } from "vite";
import { z } from "zod";

/** Where index.html loads the configuration from, before the app's own script. */
export const CONFIG_PATH = "/config.js";

const HttpUrl = z
  .url({
    protocol: /^https?$/,
    error: (issue) => (issue.input === undefined ? "is not set" : "must be an http(s) URL"),
  })
  .transform((url) => url.replace(/\/+$/, ""));

const EnvironmentSchema = z.object({
  API_URL: HttpUrl,
  WEBSITE_URL: HttpUrl,
  DEV_ROUTES: z.enum(["true", "false"], { error: 'must be "true" or "false"' }).optional(),
});

/**
 * The script that sets `window.__APP_CONFIG__`; `src/config.ts` reads it. The `/dev` pages are
 * on in the dev server and off in a build, unless `DEV_ROUTES` says otherwise (the e2e tests).
 */
export function renderConfigScript(
  source: Record<string, string | undefined>,
  mode = "production",
): string {
  // Blank counts as unset, as in the API's configuration.
  const values = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ""),
  );
  const result = EnvironmentSchema.safeParse(values);
  if (!result.success) {
    // Names and problems only: a value could be a secret one day.
    const problems = result.error.issues.map(
      (issue) => `  ${issue.path.join(".")}: ${issue.message}`,
    );
    throw new Error(
      `Invalid dashboard configuration, see environments/.env.example:\n${problems.join("\n")}`,
    );
  }
  const { API_URL, WEBSITE_URL, DEV_ROUTES } = result.data;
  const devRoutes = DEV_ROUTES === undefined ? mode === "development" : DEV_ROUTES === "true";
  const config = { apiUrl: API_URL, websiteUrl: WEBSITE_URL, devRoutes };
  return `window.__APP_CONFIG__ = ${JSON.stringify(config)};\n`;
}

function serve(script: string) {
  return (_request: IncomingMessage, response: ServerResponse) => {
    response.setHeader("Content-Type", "text/javascript; charset=utf-8");
    response.setHeader("Cache-Control", "no-store");
    response.end(script);
  };
}

function scriptFor(config: ResolvedConfig): string {
  // An empty prefix reads every variable, not only VITE_*; none of them reaches the bundle.
  return renderConfigScript(loadEnv(config.mode, config.envDir || config.root, ""), config.mode);
}

/**
 * Serves /config.js in the dev and preview servers from the env files and the shell. In
 * production, the server that delivers `dist` writes the same file (phase 6), so one build runs
 * in every environment.
 */
export function runtimeConfig(): Plugin {
  return {
    name: "jg:runtime-config",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use(CONFIG_PATH, serve(scriptFor(server.config)));
    },
    configurePreviewServer(server) {
      server.middlewares.use(CONFIG_PATH, serve(scriptFor(server.config)));
    },
  };
}
