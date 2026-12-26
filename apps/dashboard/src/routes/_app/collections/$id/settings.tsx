import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { CollectionGeneral } from "@/components/collections/collection-general.tsx";
import { CollectionListSettings } from "@/components/collections/collection-list-settings.tsx";
import { CollectionProperties } from "@/components/collections/collection-properties.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { Page } from "@/components/page.tsx";
import { CollectionTemplates } from "@/components/templates/collection-templates.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import { getCollectionOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

const TABS = ["general", "properties", "list", "templates"] as const;
type Tab = (typeof TABS)[number];

export const Route = createFileRoute("/_app/collections/$id/settings")({
  // The tab lives in the address, so a reload or a link keeps it.
  validateSearch: (search): { tab?: Tab } =>
    TABS.includes(search.tab as Tab) && search.tab !== "general" ? { tab: search.tab as Tab } : {},
  component: CollectionSettingsPage,
});

/** A collection's settings in tabs; they apply at once, without a draft. Singletons have one. */
function CollectionSettingsPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const { id } = Route.useParams();
  const { tab = "general" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  // The forms keep their own copy, so they start only with a fresh answer: with an old one, e.g.
  // from before a change on the navigation page, saving would undo that change.
  const collection = useQuery({
    ...getCollectionOptions({ path: { id } }),
    select: (result) => result.data,
    refetchOnMount: "always",
    staleTime: 0,
  });
  const data = collection.data;
  // Once open they stay, with what is not saved, also when a later answer fails.
  const [opened, setOpened] = useState<string | null>(null);
  const fresh = opened === id;
  if (!fresh && collection.isSuccess && collection.isFetchedAfterMount) setOpened(id);

  return (
    <EditLanguageProvider>
      <Page
        title={data ? t("collections.settingsTitle", { label: localized(data.label) }) : ""}
        back={
          data && (
            // A multiton's list; a singleton's address leads on to its page.
            <Link
              to="/collections/$id"
              params={{ id }}
              aria-label={t("collections.backTo", { label: localized(data.label) })}
              className={cn(
                buttonVariants({ variant: "ghost", size: "icon-sm" }),
                "size-control-touch md:size-control-sm",
              )}
            >
              <ChevronLeft aria-hidden />
            </Link>
          )
        }
      >
        <FormError
          message={collection.isError ? translateError(errorCode(collection.error)) : null}
        />
        {!fresh && !collection.isError && <Skeleton className="h-96 w-full" />}
        {data &&
          fresh &&
          (data.type === "singleton" ? (
            <CollectionGeneral key={data.id} collection={data} />
          ) : (
            <Tabs
              value={tab}
              onValueChange={(next) =>
                void navigate({
                  search: next === "general" ? {} : { tab: next as Tab },
                  replace: true,
                })
              }
              className="flex flex-col gap-4"
            >
              <TabsList variant="line" className="w-full justify-start">
                {TABS.map((each) => (
                  <TabsTrigger key={each} value={each} className="flex-none px-3">
                    {t(`collections.tabs.${each}`)}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="general" className="flex flex-col gap-4">
                <CollectionGeneral key={data.id} collection={data} />
              </TabsContent>
              <TabsContent value="properties" className="flex flex-col gap-4">
                <CollectionProperties key={data.id} collection={data} />
              </TabsContent>
              <TabsContent value="list" className="flex flex-col gap-4">
                <CollectionListSettings key={`${data.id}-${data.updatedAt}`} collection={data} />
              </TabsContent>
              <TabsContent value="templates" className="flex flex-col gap-4">
                <CollectionTemplates collection={data} />
              </TabsContent>
            </Tabs>
          ))}
      </Page>
    </EditLanguageProvider>
  );
}
