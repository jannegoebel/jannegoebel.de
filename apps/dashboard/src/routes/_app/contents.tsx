import { createFileRoute } from "@tanstack/react-router";
import { Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { CollectionIcon } from "@/components/collections/collection-icon.tsx";
import { useCreateCollection } from "@/components/collections/create-collection-context.ts";
import { NoCollections } from "@/components/collections/no-collections.tsx";
import { LinkList } from "@/components/content/link-list.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { Page } from "@/components/page.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { useCollections } from "@/lib/content/use-collections.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/_app/contents")({ component: ContentsPage });

/** Every collection in the order of the navigation; on wide screens the sidebar lists them. */
function ContentsPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const create = useCreateCollection();
  const collections = useCollections();
  const createButton = (
    <Button className="h-control-touch md:h-control" onClick={create}>
      <Plus aria-hidden />
      {t("collections.create")}
    </Button>
  );

  return (
    <Page title={t("nav.content")} actions={collections.data?.length ? createButton : undefined}>
      <FormError
        message={collections.isError ? translateError(errorCode(collections.error)) : null}
      />
      {collections.isPending ? (
        <Skeleton className="h-24 w-full" />
      ) : collections.data?.length ? (
        <LinkList
          items={collections.data.map((collection) => ({
            key: collection.id,
            link: { to: "/collections/$id/settings", params: { id: collection.id } },
            icon: <CollectionIcon type={collection.type} />,
            title: localized(collection.label),
            text: [
              t(`collections.types.${collection.type}`),
              ...(collection.type === "multiton"
                ? [t("collections.subpages", { count: collection.subpageCount })]
                : []),
              ...(collection.visible ? [] : [t("collections.hidden")]),
            ].join(" · "),
          }))}
        />
      ) : (
        !collections.isError && <NoCollections />
      )}
    </Page>
  );
}
