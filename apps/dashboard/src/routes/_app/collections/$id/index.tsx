import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, Navigate, useNavigate } from "@tanstack/react-router";
import { FilePlus, Plus, Settings } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { Page } from "@/components/page.tsx";
import { CreateSubpageDialog } from "@/components/pages/create-subpage-dialog.tsx";
import { SubpageTable } from "@/components/pages/subpage-table.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getCollectionOptions,
  listSubpagesOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/_app/collections/$id/")({ component: CollectionPage });

/** A multiton: its subpages with state and status, and the way to its settings and a new one. */
function CollectionPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const collection = useQuery({
    ...getCollectionOptions({ path: { id } }),
    select: (result) => result.data,
  });
  const multiton = collection.data?.type === "multiton";
  const subpages = useQuery({
    ...listSubpagesOptions({ path: { id } }),
    enabled: multiton,
    select: (result) => result.data,
  });
  const data = collection.data;
  // A singleton is its page.
  if (data && !multiton && data.pageId) {
    return (
      <Navigate to="/collections/$id/pages/$pageId" params={{ id, pageId: data.pageId }} replace />
    );
  }
  const create = (
    <Button className="h-control-touch md:h-control" onClick={() => setCreating(true)}>
      <Plus aria-hidden />
      {t("pages.create")}
    </Button>
  );
  const error = collection.error ?? subpages.error;

  return (
    <Page
      title={data ? localized(data.label) : ""}
      width="wide"
      badge={
        data && (
          <>
            <Badge variant="secondary">{t(`collections.types.${data.type}`)}</Badge>
            {!data.visible && <Badge variant="draft">{t("collections.hidden")}</Badge>}
          </>
        )
      }
      actions={
        data && (
          <>
            <Link
              to="/collections/$id/settings"
              params={{ id }}
              className={cn(buttonVariants({ variant: "outline" }), "h-control-touch md:h-control")}
            >
              <Settings aria-hidden />
              {t("collections.settings")}
            </Link>
            {create}
          </>
        )
      }
    >
      <FormError message={error ? translateError(errorCode(error)) : null} />
      {(collection.isPending || subpages.isPending) && !error && (
        <Skeleton className="h-48 w-full" />
      )}
      {data &&
        subpages.data &&
        (subpages.data.length > 0 ? (
          <SubpageTable collection={data} subpages={subpages.data} />
        ) : (
          <EmptyState
            icon={<FilePlus />}
            title={t("pages.emptyTitle")}
            text={t("pages.emptyText")}
            action={create}
          />
        ))}
      {data && (
        <CreateSubpageDialog
          collectionId={id}
          open={creating}
          onClose={() => setCreating(false)}
          onCreated={(page) =>
            void navigate({
              to: "/collections/$id/pages/$pageId",
              params: { id, pageId: page.id },
            })
          }
        />
      )}
    </Page>
  );
}
