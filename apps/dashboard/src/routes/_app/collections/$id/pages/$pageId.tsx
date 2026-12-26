import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import {
  type EditorTab,
  type OpenVersions,
  PageEditor,
} from "@/components/pages/editor/page-editor.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getCollectionOptions,
  getPageOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

type Search = { tab?: "settings" | "preview"; versions?: true | string };

export const Route = createFileRoute("/_app/collections/$id/pages/$pageId")({
  // The tab and the versions live in the address, so a reload or a link keeps them: `versions` is
  // there while they are open, with the id of the one that shows.
  validateSearch: ({ tab, versions }): Search => ({
    ...((tab === "settings" || tab === "preview") && { tab }),
    ...(versions === "" || versions === true
      ? { versions: true }
      : typeof versions === "string" && { versions }),
  }),
  component: PageRoute,
});

/** A page of a collection: a subpage, or the one page of a singleton. */
function PageRoute() {
  const translateError = useTranslateError();
  const { id, pageId } = Route.useParams();
  const { tab = "content", versions } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  // A reload after a conflict starts the editor anew with what the API has now.
  const [generation, setGeneration] = useState(0);
  const collection = useQuery({
    ...getCollectionOptions({ path: { id } }),
    select: (result) => result.data,
  });
  // The editor keeps its own copy; a refetch in the background must not move it. So it starts only
  // with a fresh answer: an old one has an old revision, and saving it would be a conflict.
  const page = useQuery({
    ...getPageOptions({ path: { id: pageId } }),
    select: (result) => result.data,
    refetchOnWindowFocus: false,
    refetchOnMount: "always",
    staleTime: 0,
  });
  const error = collection.error ?? page.error;

  if (error) {
    return (
      <div className="p-4 md:p-6">
        <FormError message={translateError(errorCode(error))} />
      </div>
    );
  }
  if (!collection.data || !page.data || !page.isFetchedAfterMount) {
    return (
      <div className="flex flex-col gap-4 p-4 md:p-6">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }
  return (
    <EditLanguageProvider>
      <PageEditor
        key={`${page.data.id}-${generation}`}
        collection={collection.data}
        page={page.data}
        tab={tab}
        onTab={(next: EditorTab) =>
          void navigate({ search: next === "content" ? {} : { tab: next }, replace: true })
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
        // The collection as well: a property deleted meanwhile is what may have changed the page.
        onReload={() =>
          void Promise.all([collection.refetch(), page.refetch()]).then(() =>
            setGeneration((count) => count + 1),
          )
        }
      />
    </EditLanguageProvider>
  );
}
