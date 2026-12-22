import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  type ErrorComponentProps,
  Link,
  Outlet,
  useRouter,
} from "@tanstack/react-router";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { PageMessage } from "@/components/page-message.tsx";
import { AppShell } from "@/components/shell/app-shell.tsx";
import { Toaster } from "@/components/toaster.tsx";
import { useTranslation } from "react-i18next";

export type RouterContext = { queryClient: QueryClient };

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootLayout,
  errorComponent: RootError,
  notFoundComponent: NotFound,
});

// Pages before signing in have no shell; the app's pages get it from `_app`.
function RootLayout() {
  return (
    <>
      <Outlet />
      <Toaster />
    </>
  );
}

// Replaces the whole shell: the error may come from the shell itself.
function RootError({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation();
  const router = useRouter();

  const retry = () => {
    reset();
    void router.invalidate();
  };

  return (
    <main className="h-dvh overflow-y-auto">
      <PageMessage title={t("errorPage.title")} description={t("errorPage.description")}>
        <Button onClick={retry}>{t("errorPage.retry")}</Button>
        {import.meta.env.DEV && (
          <pre className="max-w-full overflow-auto text-left text-muted-foreground">
            {error instanceof Error ? (error.stack ?? error.message) : String(error)}
          </pre>
        )}
      </PageMessage>
    </main>
  );
}

// Inside the shell, in place of the page: an unknown address is no secret.
function NotFound() {
  const { t } = useTranslation();
  return (
    <AppShell>
      <PageMessage title={t("notFound.title")} description={t("notFound.description")}>
        {/* cn resolves the base's transparent border against the variant's, as Button does. */}
        <Link to="/" className={cn(buttonVariants({ variant: "outline" }))}>
          {t("notFound.home")}
        </Link>
      </PageMessage>
    </AppShell>
  );
}
