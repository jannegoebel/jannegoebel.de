import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import type { AstroIntegration } from "astro";
import { defineConfig, envField } from "astro/config";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";
import { environmentProblems, SECRET_VARIABLES, URL_VARIABLES } from "./src/config/environment.ts";
import { DEFAULT_LOCALE, LOCALES } from "./src/i18n/routes.ts";

const envDir = fileURLToPath(new URL("./environments", import.meta.url));

/**
 * The dev server does not start with an invalid environment; `server.ts` checks the built one.
 * Astro's `validateSecrets` is too late for this: it checks when the first page is requested.
 */
const checkEnvironment: AstroIntegration = {
  name: "jg:check-environment",
  hooks: {
    "astro:config:setup": ({ command }) => {
      if (command !== "dev") return;
      const file = `${envDir}/.env.development`;
      const fromFile = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
      const problems = environmentProblems({ ...fromFile, ...process.env });
      if (problems.length > 0) {
        throw new Error(
          `Invalid environment, see environments/.env.example:\n  ${problems.join("\n  ")}`,
        );
      }
    },
  },
};

/**
 * Pages for development only: without a route in the build, their addresses are a real 404 there.
 * `/dev/image` is in every build and answers 404 unless `DEV_ROUTES` is set: the e2e tests need it
 * in their production build, as they need the API's dev routes.
 */
const devPages: AstroIntegration = {
  name: "jg:dev-pages",
  hooks: {
    "astro:config:setup": ({ command, injectRoute }) => {
      const image = new URL("./src/dev/image.astro", import.meta.url);
      injectRoute({ pattern: "/dev/image", entrypoint: image });
      if (command !== "dev") return;
      for (const page of ["status", "tokens", "blocks"]) {
        const entrypoint = new URL(`./src/dev/${page}.astro`, import.meta.url);
        injectRoute({ pattern: `/dev/${page}`, entrypoint });
      }
    },
  },
};

// Same host as the API on 127.0.0.1:4110 and the dashboard on 5110.
export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  integrations: [react(), checkEnvironment, devPages],
  server: { host: "127.0.0.1", port: 4310 },
  devToolbar: { enabled: false },
  // German without a prefix, English under /en. No fallback: a page missing in one language is a 404.
  i18n: {
    locales: [...LOCALES],
    defaultLocale: DEFAULT_LOCALE,
    routing: { prefixDefaultLocale: false },
  },
  env: {
    // "secret" means read at run time; Astro writes "public" values into the build.
    schema: {
      ...Object.fromEntries(
        URL_VARIABLES.map((name) => [
          name,
          envField.string({ context: "server", access: "secret", url: true }),
        ]),
      ),
      ...Object.fromEntries(
        SECRET_VARIABLES.map((name) => [
          name,
          envField.string({ context: "server", access: "secret" }),
        ]),
      ),
      // The /dev pages in a build; `astro dev` has them anyway.
      DEV_ROUTES: envField.boolean({ context: "server", access: "secret", optional: true }),
    },
  },
  vite: {
    plugins: [tailwindcss()],
    // Env files as in the other apps: environments/.env.<mode>.
    envDir,
  },
});
