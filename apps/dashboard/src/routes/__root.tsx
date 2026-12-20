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

export type RouterContext = { queryClient: QueryClient };

export const Route = createRootRouteWithContext<RouterContext>()({
  component: Outlet,
  errorComponent: RootError,
  notFoundComponent: NotFound,
});

// Texts move to i18n in slice D4.
function RootError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();

  const retry = () => {
    reset();
    void router.invalidate();
  };

  return (
    <PageMessage
      title="Etwas ist schiefgelaufen"
      description="Lade die Seite neu. Hilft das nicht, versuch es später noch einmal."
    >
      <Button onClick={retry}>Neu laden</Button>
      {import.meta.env.DEV && (
        <pre className="max-w-full overflow-auto text-left text-muted-foreground">
          {error instanceof Error ? (error.stack ?? error.message) : String(error)}
        </pre>
      )}
    </PageMessage>
  );
}

function NotFound() {
  return (
    <PageMessage title="Seite nicht gefunden" description="Diese Adresse gibt es nicht (mehr).">
      <Link to="/" className={buttonVariants({ variant: "outline" })}>
        Zur Startseite
      </Link>
    </PageMessage>
  );
}
