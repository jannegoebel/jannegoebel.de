import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig, envField } from "astro/config";
import { fileURLToPath } from "node:url";
import { DEFAULT_LOCALE, LOCALES } from "./src/i18n/routes.ts";

// Same host as the API on 127.0.0.1:4110 and the dashboard on 5110.
export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  integrations: [react()],
  server: { host: "127.0.0.1", port: 4310 },
  devToolbar: { enabled: false },
  // German without a prefix, English under /en. No fallback: a page missing in one language is a 404.
  i18n: {
    locales: [...LOCALES],
    defaultLocale: DEFAULT_LOCALE,
    routing: { prefixDefaultLocale: false },
  },
  env: {
    schema: {
      // "secret" means read at run time; Astro writes "public" values into the build.
      WEBSITE_URL: envField.string({ context: "server", access: "secret", url: true }),
    },
  },
  vite: {
    plugins: [tailwindcss()],
    // Env files as in the other apps: environments/.env.<mode>.
    envDir: fileURLToPath(new URL("./environments", import.meta.url)),
  },
});
