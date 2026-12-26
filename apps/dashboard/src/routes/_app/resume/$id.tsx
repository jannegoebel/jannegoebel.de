import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { LoadError } from "@/components/content/list-states.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { ResumeEntryEditor } from "@/components/resume/resume-entry-editor.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { listResumeEntriesOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { ResumeEntry } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_app/resume/$id")({ component: ResumeEntryRoute });

/** One resume entry. */
function ResumeEntryRoute() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { id } = Route.useParams();
  // From the list, which holds all of each entry. The form keeps its own copy, so it starts with
  // a fresh answer; saving an old one would undo a change from another tab.
  const entry = useQuery({
    ...listResumeEntriesOptions(),
    select: (result) => result.data.find((each) => each.id === id) ?? null,
    refetchOnWindowFocus: false,
    refetchOnMount: "always",
    staleTime: 0,
  });
  // Once open it stays, with what is not saved, whatever a later answer or a lost network says.
  const [opened, setOpened] = useState<ResumeEntry | null>(null);
  const shown = opened?.id === id ? opened : null;
  // After a failed answer the old one is still there, so `data` alone does not say it is fresh.
  const fresh = entry.isSuccess && entry.isFetchedAfterMount;
  if (!shown && fresh && entry.data) setOpened(entry.data);

  if (shown) {
    return (
      <EditLanguageProvider>
        <ResumeEntryEditor key={shown.id} entry={shown} />
      </EditLanguageProvider>
    );
  }
  if (fresh && entry.data === null) {
    return (
      <div className="p-4 md:p-6">
        <FormError message={translateError("resume_entry_not_found")} />
      </div>
    );
  }
  if (entry.isError) {
    return (
      <div className="p-4 md:p-6">
        <LoadError
          title={t("resume.loadError")}
          text={translateError(errorCode(entry.error))}
          onRetry={() => void entry.refetch()}
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
