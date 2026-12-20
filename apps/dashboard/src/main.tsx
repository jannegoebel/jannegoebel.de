import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { config } from "@/config.ts";
import { configureApiClient } from "@/lib/api/client.ts";
import "@/lib/i18n/i18n.ts";
import { ThemeProvider } from "@/lib/theme/theme-provider.tsx";
import { createAppRouter } from "@/router.ts";
import "@/index.css";

configureApiClient(config.apiUrl);

const router = createAppRouter();

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <QueryClientProvider client={router.options.context.queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </ThemeProvider>
  </StrictMode>,
);
