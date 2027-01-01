import { pathOf } from "@jg/content/plain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { EllipsisVertical, ExternalLink, EyeOff, PencilLine, Trash2 } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";
import { SignalDot } from "@/components/content/signal-dot.tsx";
import { SortableArea } from "@/components/content/sortable-area.tsx";
import { useSortableItem } from "@/components/content/use-sortable-item.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  listSubpagesQueryKey,
  setSubpageOrderMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection, PageSummary, PropertyDefinition } from "@/lib/api/internal/types.gen.ts";
import { moved } from "@/lib/content/moved.ts";
import { useOpenOnWebsite } from "@/lib/content/open-on-website.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { DeletePageDialog, UnpublishPageDialog } from "./page-dialogs.tsx";
import { PageStateBadge } from "./page-state-badge.tsx";

type SelectProperty = Extract<PropertyDefinition, { type: "select" }>;

/**
 * The status column: the property the overview filters by, else the first select; none without
 * a select.
 */
function statusProperty(collection: Collection): SelectProperty | undefined {
  const selects = collection.properties.filter(
    (property): property is SelectProperty => property.type === "select",
  );
  return selects.find(({ id }) => id === collection.listSettings?.filter) ?? selects[0];
}

/**
 * The subpages of a multiton with state, status and date. With manual sorting they move by their
 * grip, and each move is saved at once. The table scrolls sideways in its box on the phone.
 */
export function SubpageTable({
  collection,
  subpages,
}: {
  collection: Collection;
  subpages: PageSummary[];
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const localized = useLocalized();
  const queryClient = useQueryClient();
  const [rows, setRows] = useState(subpages);
  const [unpublishing, setUnpublishing] = useState<{ id: string; title: string } | null>(null);
  const [deleting, setDeleting] = useState<{ id: string; title: string } | null>(null);
  useEffect(() => setRows(subpages), [subpages]);
  const manual = collection.listSettings?.sort.by === "manual";
  const status = statusProperty(collection);
  const queryKey = listSubpagesQueryKey({ path: { id: collection.id } });
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const order = useMutation({
    ...setSubpageOrderMutation(),
    onError: (failure) => {
      setRows(subpages);
      toast.error(translateError(errorCode(failure)));
    },
    onSettled: refresh,
  });
  const items = rows.map((row) => ({ id: row.id, name: localized(row.title), row }));

  const table = (
    <table className="w-full min-w-[44rem] text-left">
      <thead className="border-b text-muted-foreground">
        <tr>
          {manual && (
            <th className="w-0 p-0">
              <span className="sr-only">{t("pages.columns.move")}</span>
            </th>
          )}
          <th className="px-3 py-2 font-normal">{t("pages.columns.title")}</th>
          <th className="px-3 py-2 font-normal">{t("pages.columns.slug")}</th>
          {status && <th className="px-3 py-2 font-normal">{localized(status.name)}</th>}
          <th className="px-3 py-2 font-normal">{t("pages.columns.state")}</th>
          <th className="px-3 py-2 font-normal">{t("pages.columns.published")}</th>
          <th className="w-0 p-0">
            <span className="sr-only">{t("pages.columns.actions")}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <SubpageRow
            key={item.id}
            item={item}
            collection={collection}
            status={status}
            manual={manual}
            disabled={order.isPending}
            onUnpublish={() => setUnpublishing({ id: item.id, title: item.name })}
            onDelete={() => setDeleting({ id: item.id, title: item.name })}
          />
        ))}
      </tbody>
    </table>
  );

  return (
    <>
      <div data-scroll-x className="relative overflow-x-auto border bg-card">
        {/* Only manual sorting moves rows; the area is there either way for the rows' hooks. */}
        <SortableArea
          items={items}
          disabled={!manual || order.isPending}
          onMove={(from, to) => {
            const next = moved(rows, from, to);
            setRows(next);
            order.mutate({
              path: { id: collection.id },
              body: { pages: next.map(({ id }) => id) },
            });
          }}
        >
          {table}
        </SortableArea>
      </div>
      <UnpublishPageDialog
        page={unpublishing}
        onClose={() => setUnpublishing(null)}
        onDone={() => {
          setUnpublishing(null);
          void refresh();
        }}
      />
      <DeletePageDialog
        page={deleting}
        onClose={() => setDeleting(null)}
        onDone={() => {
          setDeleting(null);
          void refresh();
        }}
      />
    </>
  );
}

function SubpageRow({
  item,
  collection,
  status,
  manual,
  disabled,
  onUnpublish,
  onDelete,
}: {
  item: { id: string; name: string; row: PageSummary };
  collection: Collection;
  status: SelectProperty | undefined;
  manual: boolean;
  disabled: boolean;
  onUnpublish: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { date } = useDateFormat();
  const openOnWebsite = useOpenOnWebsite();
  const navigate = useNavigate();
  const { setNodeRef, style, isDragging, grip } = useSortableItem(item, disabled || !manual);
  const { row } = item;
  const path = pathOf("de", collection.slug.de, row.slug.de);
  const option = status?.options.find(({ id }) => id === row.properties[status.id]);
  const cell = (content: ReactNode, className?: string) => (
    <td className={cn("px-3 py-2", className)}>{content}</td>
  );

  return (
    <tr
      ref={manual ? setNodeRef : undefined}
      style={manual ? style : undefined}
      className={cn("border-t first:border-t-0 bg-card", isDragging && "relative z-10 shadow-menu")}
    >
      {manual && <td className="py-1 pl-1">{grip}</td>}
      {cell(
        <Link
          to="/collections/$id/pages/$pageId"
          params={{ id: collection.id, pageId: row.id }}
          className="type-ui underline-offset-4 outline-none hover:underline focus-visible:underline"
        >
          {item.name}
        </Link>,
        "max-w-64 truncate",
      )}
      {cell(path, "max-w-64 truncate text-muted-foreground")}
      {status &&
        cell(
          option ? (
            <span className="flex items-center gap-1.5">
              <SignalDot color={option.color} />
              {localized(option.label)}
            </span>
          ) : (
            <span className="text-muted-foreground">–</span>
          ),
        )}
      {cell(<PageStateBadge state={row.state} />)}
      {cell(row.publishedAt ? date(row.publishedAt) : "–", "text-muted-foreground")}
      <td className="py-1 pr-1">
        <div className="flex">
          <Link
            to="/collections/$id/pages/$pageId"
            params={{ id: collection.id, pageId: row.id }}
            aria-label={t("pages.editPage", { title: item.name })}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-xs" }),
              "size-control-touch md:size-control-sm",
            )}
          >
            <PencilLine aria-hidden />
          </Link>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="size-control-touch md:size-control-sm"
                  aria-label={t("pages.actionsFor", { title: item.name })}
                />
              }
            >
              <EllipsisVertical aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem
                onClick={() =>
                  void navigate({
                    to: "/collections/$id/pages/$pageId",
                    params: { id: collection.id, pageId: row.id },
                  })
                }
              >
                <PencilLine aria-hidden />
                {t("pages.open")}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() =>
                  openOnWebsite(path, { live: row.state === "published" && collection.visible })
                }
              >
                <ExternalLink aria-hidden />
                {t("pages.viewOnWebsite")}
              </DropdownMenuItem>
              {row.state !== "draft" && (
                <DropdownMenuItem onClick={onUnpublish}>
                  <EyeOff aria-hidden />
                  {t("pages.unpublish")}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2 aria-hidden />
                {t("pages.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </td>
    </tr>
  );
}
