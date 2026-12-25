import { createFileRoute, notFound } from "@tanstack/react-router";
import { DevPreview } from "@/components/dev/dev-preview.tsx";
import { config } from "@/config.ts";

export const Route = createFileRoute("/dev/preview")({
  beforeLoad: () => {
    if (!config.devRoutes) throw notFound();
  },
  component: PreviewPage,
});

function PreviewPage() {
  return (
    <main className="mx-auto flex w-full max-w-[120rem] flex-col gap-4 p-4 md:p-6">
      <h1 className="type-page-title">Preview</h1>
      <DevPreview />
    </main>
  );
}
