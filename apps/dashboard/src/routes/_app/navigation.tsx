import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Earth, House, ListOrdered, Lock, TriangleAlert, User } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { Switch } from "@/components/_shadcn/ui/switch.tsx";
import { CollectionIcon } from "@/components/collections/collection-icon.tsx";
import { SortableList } from "@/components/content/sortable-list.tsx";
import { moved } from "@/lib/content/moved.ts";
import { FormError } from "@/components/form/form-error.tsx";
import { Page } from "@/components/page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getNavigationOptions,
  getNavigationQueryKey,
  listCollectionsQueryKey,
  setNavigationMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { NavigationEntry } from "@/lib/api/internal/types.gen.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

export const Route = createFileRoute("/_app/navigation")({ component: NavigationPage });

const MODULE_ICONS: Record<string, ReactNode> = {
  jannegram: <Earth aria-hidden />,
  resume: <ListOrdered aria-hidden />,
  contact: <User aria-hidden />,
};

const idOf = (entry: NavigationEntry) => (entry.kind === "module" ? entry.key : entry.id);

/**
 * Module tabs and collections in one list: their order and whether the website shows them. Every
 * move and switch is saved at once; Home stays at the edge.
 */
function NavigationPage() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const queryClient = useQueryClient();
  const navigation = useQuery({ ...getNavigationOptions(), select: (result) => result.data });
  const [entries, setEntries] = useState<NavigationEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (navigation.data) setEntries(navigation.data.entries);
  }, [navigation.data]);

  const save = useMutation({
    ...setNavigationMutation(),
    onSuccess: ({ data }) => {
      queryClient.setQueryData(getNavigationQueryKey(), (old: object | undefined) => ({
        ...old,
        data,
      }));
      // Collections carry their visibility, and the sidebar their order.
      void queryClient.invalidateQueries({ queryKey: listCollectionsQueryKey() });
    },
    onError: (failure) => {
      setError(translateError(errorCode(failure)));
      // Back to what is stored, e.g. after a collection was made in another tab.
      setEntries(navigation.data?.entries ?? null);
      void queryClient.invalidateQueries({ queryKey: getNavigationQueryKey() });
    },
  });

  const change = (next: NavigationEntry[]) => {
    setError(null);
    setEntries(next);
    save.mutate({
      body: {
        entries: next.map((entry) =>
          entry.kind === "module"
            ? { kind: "module", key: entry.key, visible: entry.visible }
            : { kind: "collection", id: entry.id, visible: entry.visible },
        ),
      },
    });
  };
  const items = (entries ?? []).map((entry) => ({
    id: idOf(entry),
    name: localized(entry.label),
    entry,
  }));

  return (
    <Page title={t("nav.navigation")}>
      <Alert>
        <TriangleAlert aria-hidden />
        <AlertTitle>{t("navigation.fixedTitle")}</AlertTitle>
        <AlertDescription>{t("navigation.fixedText")}</AlertDescription>
      </Alert>
      <FormError
        message={error ?? (navigation.isError ? translateError(errorCode(navigation.error)) : null)}
      />
      {entries === null ? (
        !navigation.isError && <Skeleton className="h-60 w-full" />
      ) : (
        <div className="border">
          <Row
            grip={
              <span
                aria-hidden
                className="grid size-control-touch shrink-0 place-items-center text-muted-foreground md:size-control-sm [&_svg]:size-4"
              >
                <Lock />
              </span>
            }
            icon={<House aria-hidden />}
            title={t("nav.home")}
            text={t("navigation.fixed")}
            visible
            disabled
            onVisible={() => {}}
            first
          />
          <SortableList
            items={items}
            onMove={(from, to) => change(moved(entries, from, to))}
            disabled={save.isPending}
          >
            {({ entry, name }, grip) => (
              <Row
                grip={grip}
                icon={
                  entry.kind === "module" ? (
                    MODULE_ICONS[entry.key]
                  ) : (
                    <CollectionIcon type={entry.type} />
                  )
                }
                title={name}
                text={
                  entry.kind === "module"
                    ? t("navigation.module")
                    : `${t("navigation.collection")} · ${t(`collections.types.${entry.type}`)}`
                }
                visible={entry.visible}
                disabled={save.isPending}
                onVisible={(visible) =>
                  change(
                    entries.map((each) =>
                      idOf(each) === idOf(entry) ? { ...each, visible } : each,
                    ),
                  )
                }
              />
            )}
          </SortableList>
        </div>
      )}
    </Page>
  );
}

function Row({
  grip,
  icon,
  title,
  text,
  visible,
  disabled,
  onVisible,
  first = false,
}: {
  grip: ReactNode;
  icon: ReactNode;
  title: string;
  text: string;
  visible: boolean;
  disabled: boolean;
  onVisible: (visible: boolean) => void;
  first?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        "grid grid-cols-[auto_auto_minmax(0,1fr)_auto] items-center gap-2 bg-card py-2 pr-3 pl-1",
        !first && "border-t",
      )}
    >
      {grip}
      <span aria-hidden className="grid size-7 place-items-center bg-muted [&_svg]:size-4">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="truncate type-ui">{title}</p>
        <p className="truncate text-muted-foreground">{text}</p>
      </div>
      <label className="flex items-center gap-2">
        <span className="hidden text-muted-foreground sm:inline">
          {visible ? t("navigation.visible") : t("navigation.hidden")}
        </span>
        <Switch
          checked={visible}
          disabled={disabled}
          onCheckedChange={onVisible}
          aria-label={t("navigation.visibleLabel", { name: title })}
        />
      </label>
    </div>
  );
}
