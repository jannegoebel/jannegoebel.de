import type { QueryClient } from "@tanstack/react-query";
import {
  createRootRouteWithContext,
  type ErrorComponentProps,
  Link,
  Outlet,
  useRouter,
} from "@tanstack/react-router";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { PageMessage } from "@/components/page-message.tsx";
import { useTranslation } from "react-i18next";

export type RouterContext = { queryClient: QueryClient };

export const Route = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  errorComponent: RootError,
  notFoundComponent: NotFound,
});

function RootError({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation();
  const router = useRouter();

  const retry = () => {
    reset();
    void router.invalidate();
  };

  return (
    <PageMessage title={t("errorPage.title")} description={t("errorPage.description")}>
      <Button onClick={retry}>{t("errorPage.retry")}</Button>
      {import.meta.env.DEV && (
        <pre className="max-w-full overflow-auto text-left text-muted-foreground">
          {error instanceof Error ? (error.stack ?? error.message) : String(error)}
        </pre>
      )}
    </PageMessage>
  );
}

function NotFound() {
  const { t } = useTranslation();
  return (
    <PageMessage title={t("notFound.title")} description={t("notFound.description")}>
      <Link to="/" className={buttonVariants({ variant: "outline" })}>
        {t("notFound.home")}
      </Link>
    </PageMessage>
  );
}
