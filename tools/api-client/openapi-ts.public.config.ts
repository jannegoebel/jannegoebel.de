import { defineConfig } from "@hey-api/openapi-ts";

// Run through `pnpm api:generate` at the root, which exports the specs first. The website calls the
// API from its server only, so it needs no TanStack Query and no zod.
export default defineConfig({
  input: "../../apps/api/openapi/public.json",
  output: {
    path: "../../apps/web/src/lib/api/public",
    // With extensions the client also runs in Node's test runner, without a bundler.
    module: { extension: ".ts" },
  },
  plugins: ["@hey-api/typescript", "@hey-api/sdk", "@hey-api/client-fetch"],
});
