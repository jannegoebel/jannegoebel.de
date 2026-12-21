import { defineConfig } from "@hey-api/openapi-ts";

// Run through `pnpm api:generate` at the root, which exports the specs first. Paths are relative to
// this folder. The output is committed, so the dashboard builds without a running API.
export default defineConfig({
  input: "../../apps/api/openapi/internal.json",
  output: "../../apps/dashboard/src/lib/api/internal",
  plugins: [
    "@hey-api/typescript",
    "@hey-api/sdk",
    "@hey-api/client-fetch",
    "zod",
    "@tanstack/react-query",
  ],
});
