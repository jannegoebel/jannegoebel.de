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

const EnvironmentSchema = z.object({ API_URL: HttpUrl, WEBSITE_URL: HttpUrl });

/** The script that sets `window.__APP_CONFIG__`; `src/config.ts` reads it. */
export function renderConfigScript(source: Record<string, string | undefined>): string {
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
  const config = { apiUrl: result.data.API_URL, websiteUrl: result.data.WEBSITE_URL };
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
  return renderConfigScript(loadEnv(config.mode, config.envDir || config.root, ""));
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
