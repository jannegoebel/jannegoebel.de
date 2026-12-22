import { createRouter } from "@tanstack/react-router";
import { createQueryClient } from "@/lib/query/query-client.ts";
import { routeTree } from "@/routeTree.gen.ts";

export function createAppRouter() {
  const queryClient = createQueryClient({
    onUnauthorized: () => {
      queryClient.clear();
      const { pathname, href } = router.state.location;
      if (pathname.startsWith("/sign-in")) return;
      void router.navigate({ to: "/sign-in", search: { returnTo: href } });
    },
  });
  const router = createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    // Loaders read through TanStack Query, which decides what is fresh.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
  });
  return router;
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
