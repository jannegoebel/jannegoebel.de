import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { LoadError } from "@/components/content/list-states.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { LandmarkEditor } from "@/components/jannegram/landmark-editor.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { listLandmarksOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Landmark } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_app/jannegram/$id")({ component: LandmarkRoute });

/** One landmark. */
function LandmarkRoute() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { id } = Route.useParams();
  // From the list, which holds all of each landmark. The form keeps its own copy, so it starts with
  // a fresh answer; saving an old one would undo a change from another tab.
  const landmark = useQuery({
    ...listLandmarksOptions(),
    select: (result) => result.data.find((each) => each.id === id) ?? null,
    refetchOnWindowFocus: false,
    refetchOnMount: "always",
    staleTime: 0,
  });
  // Once open it stays, with what is not saved, whatever a later answer or a lost network says.
  const [opened, setOpened] = useState<Landmark | null>(null);
  const shown = opened?.id === id ? opened : null;
  // After a failed answer the old one is still there, so `data` alone does not say it is fresh.
  const fresh = landmark.isSuccess && landmark.isFetchedAfterMount;
  if (!shown && fresh && landmark.data) setOpened(landmark.data);

  if (shown) {
    return (
      <EditLanguageProvider>
        <LandmarkEditor key={shown.id} landmark={shown} />
      </EditLanguageProvider>
    );
  }
  if (fresh && landmark.data === null) {
    return (
      <div className="p-4 md:p-6">
        <FormError message={translateError("landmark_not_found")} />
      </div>
    );
  }
  if (landmark.isError) {
    return (
      <div className="p-4 md:p-6">
        <LoadError
          title={t("jannegram.loadError")}
          text={translateError(errorCode(landmark.error))}
          onRetry={() => void landmark.refetch()}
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
