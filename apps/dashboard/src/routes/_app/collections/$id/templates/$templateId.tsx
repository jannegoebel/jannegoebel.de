import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TemplateEditor } from "@/components/templates/template-editor.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getCollectionOptions,
  listTemplatesOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Template } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/_app/collections/$id/templates/$templateId")({
  // The tab lives in the address, as in the page editor.
  validateSearch: ({ tab }): { tab?: "preview" } => (tab === "preview" ? { tab } : {}),
  component: TemplateRoute,
});

/** A template of a collection. */
function TemplateRoute() {
  const translateError = useTranslateError();
  const { id, templateId } = Route.useParams();
  const { tab = "content" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const collection = useQuery({
    ...getCollectionOptions({ path: { id } }),
    select: (result) => result.data,
  });
  // From the list: it has the blocks, too. The editor keeps its own copy, so it starts with a
  // fresh answer; saving an old one would undo a change from another tab.
  const template = useQuery({
    ...listTemplatesOptions({ path: { id } }),
    select: (result) => result.data.find((each) => each.id === templateId) ?? null,
    refetchOnWindowFocus: false,
    refetchOnMount: "always",
    staleTime: 0,
  });
  // Once open it stays, with what is not saved, whatever a later answer or a lost network says.
  const [opened, setOpened] = useState<Template | null>(null);
  const shown = opened?.id === templateId ? opened : null;
  // After a failed answer the old one is still there, so `data` alone does not say it is fresh.
  const fresh = template.isSuccess && template.isFetchedAfterMount;
  if (!shown && fresh && template.data) setOpened(template.data);
  const error = (collection.data ? null : collection.error) ?? (shown ? null : template.error);
  const gone = !shown && fresh && template.data === null;

  if (error || gone) {
    return (
      <div className="p-4 md:p-6">
        <FormError message={translateError(error ? errorCode(error) : "template_not_found")} />
      </div>
    );
  }
  if (!collection.data || !shown) {
    return (
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  return (
    <EditLanguageProvider>
      <TemplateEditor
        key={shown.id}
        collection={collection.data}
        template={shown}
        tab={tab}
        onTab={(next) =>
          void navigate({ search: next === "content" ? {} : { tab: next }, replace: true })
        }
      />
    </EditLanguageProvider>
  );
}
