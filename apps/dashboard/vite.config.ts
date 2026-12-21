import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { defineConfig } from "vite";
import { runtimeConfig } from "./plugins/runtime-config.ts";

// Same site as the API on 127.0.0.1:4110, so its session cookie works in phase 1.
const server = { host: "127.0.0.1", port: 5110, strictPort: true };

export default defineConfig({
  server,
  preview: server,
  // Env files live next to the API's: environments/.env.<mode>.
  envDir: "environments",
  plugins: [
    runtimeConfig(),
    // Before react(): generates src/routeTree.gen.ts and splits each route into its own chunk.
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    tailwindcss(),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
  ],
  resolve: {
    alias: { "@": resolve(import.meta.dirname, "./src") },
  },
});
