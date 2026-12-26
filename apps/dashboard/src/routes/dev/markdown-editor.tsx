import { createFileRoute, notFound } from "@tanstack/react-router";
import { DevMarkdownEditor } from "@/components/dev/dev-markdown-editor.tsx";
import { config } from "@/config.ts";

// Outside `_app`: without a session it also opens on a phone, where the API is out of reach.
export const Route = createFileRoute("/dev/markdown-editor")({
  beforeLoad: () => {
    if (!config.devRoutes) throw notFound();
  },
  component: MarkdownEditorPage,
});

function MarkdownEditorPage() {
  return (
    <main className="mx-auto flex w-full max-w-[80ch] flex-col gap-4 p-4 md:p-6">
      <h1 className="type-page-title">Markdown editor</h1>
      <DevMarkdownEditor />
    </main>
  );
}
