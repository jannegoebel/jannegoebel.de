import { createFileRoute, notFound } from "@tanstack/react-router";
import { DevImageField } from "@/components/dev/dev-image-field.tsx";
import { Page } from "@/components/page.tsx";
import { config } from "@/config.ts";

// Where ImageField can be tried before any content uses it; only where the API has the dev routes.
export const Route = createFileRoute("/_app/dev/image-field")({
  beforeLoad: () => {
    if (!config.devRoutes) throw notFound();
  },
  component: ImageFieldPage,
});

function ImageFieldPage() {
  return (
    <Page title="ImageField">
      <DevImageField />
    </Page>
  );
}
