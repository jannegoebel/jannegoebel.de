import node from "@astrojs/node";
import react from "@astrojs/react";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

// Same host as the API on 127.0.0.1:4110 and the dashboard on 5110.
export default defineConfig({
  output: "server",
  adapter: node({ mode: "standalone" }),
  integrations: [react()],
  server: { host: "127.0.0.1", port: 4310 },
  devToolbar: { enabled: false },
  vite: { plugins: [tailwindcss()] },
});
