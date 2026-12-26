import { LEGAL_PAGE_KEYS, type LegalPageKey } from "@jg/content/plain";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { LoadError } from "@/components/content/list-states.tsx";
import { LegalEditor, type LegalTab } from "@/components/legal-pages/legal-editor.tsx";
import type { OpenVersions } from "@/components/pages/editor/layout.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import { getLegalPageOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { LegalPage } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

type Search = { tab?: "preview"; versions?: true | string };

export const Route = createFileRoute("/_app/legal-pages/$key")({
  // As for a page of a collection: a reload or a link keeps the tab and the versions.
  validateSearch: ({ tab, versions }): Search => ({
    ...(tab === "preview" && { tab }),
    ...(versions === "" || versions === true
      ? { versions: true }
      : typeof versions === "string" && { versions }),
  }),
  beforeLoad: ({ params }) => {
    if (!LEGAL_PAGE_KEYS.some((key) => key === params.key)) throw notFound();
  },
  component: LegalPageRoute,
});

/** Imprint or privacy policy. */
function LegalPageRoute() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { key: param } = Route.useParams();
  // Checked in `beforeLoad`.
  const key = param as LegalPageKey;
  const { tab = "text", versions } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  // The editor keeps its own copy, so it starts only with a fresh answer: an old one has an old
  // revision, and saving it would be a conflict.
  const page = useQuery({
    ...getLegalPageOptions({ path: { key } }),
    select: (result) => result.data,
    refetchOnWindowFocus: false,
    refetchOnMount: "always",
    staleTime: 0,
  });
  // Once open it stays, whatever a later answer says; a reload after a conflict starts it anew.
  const [opened, setOpened] = useState<{ page: LegalPage; generation: number } | null>(null);
  const shown = opened?.page.key === key ? opened : null;
  if (!shown && page.isSuccess && page.isFetchedAfterMount) {
    setOpened({ page: page.data, generation: 0 });
  }

  async function reload() {
    const { data, error } = await page.refetch();
    // The editor stays as it is, with the button to try again.
    if (error || !data) return void toast.error(translateError(errorCode(error)));
    setOpened((current) => ({ page: data, generation: (current?.generation ?? 0) + 1 }));
  }

  if (!shown) {
    return (
      <div className="flex flex-col gap-4 p-4 md:p-6">
        {page.isError ? (
          <LoadError
            title={t("legalPages.loadError")}
            text={translateError(errorCode(page.error))}
            onRetry={() => void page.refetch()}
          />
        ) : (
          <>
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-96 w-full" />
          </>
        )}
      </div>
    );
  }
  return (
    <EditLanguageProvider>
      <LegalEditor
        key={`${key}-${shown.generation}`}
        page={shown.page}
        tab={tab}
        onTab={(next: LegalTab) =>
          void navigate({ search: next === "text" ? {} : { tab: next }, replace: true })
        }
        versions={versions === undefined ? null : { id: versions === true ? null : versions }}
        onVersions={(next: OpenVersions, step = false) =>
          void navigate({
            search: ({ tab: stays }) => ({
              ...(stays && { tab: stays }),
              ...(next && { versions: next.id ?? true }),
            }),
            replace: !step,
          })
        }
        onReload={() => void reload()}
      />
    </EditLanguageProvider>
  );
}
