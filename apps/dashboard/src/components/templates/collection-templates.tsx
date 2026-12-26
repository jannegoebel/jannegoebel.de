import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { LayoutTemplate, Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { listTemplatesOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection, Template } from "@/lib/api/internal/types.gen.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import {
  CreateTemplateDialog,
  DeleteTemplateDialog,
  RenameTemplateDialog,
} from "./template-dialogs.tsx";
import { TemplateMenu } from "./template-menu.tsx";
import { useDuplicateTemplate, useTemplates } from "./use-templates.ts";

/**
 * The Templates tab of a multiton (design system: PageTemplates): what a new subpage begins with,
 * by name. A row opens the template; it has no grip, because the order means nothing.
 */
export function CollectionTemplates({ collection }: { collection: Collection }) {
  const { t, i18n } = useTranslation();
  const translateError = useTranslateError();
  const { date } = useDateFormat();
  const { refresh, latest } = useTemplates(collection.id);
  const duplicate = useDuplicateTemplate(collection.id);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<Template | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);
  const templates = useQuery({
    ...listTemplatesOptions({ path: { id: collection.id } }),
    select: (result) => result.data,
  });

  if (templates.isPending) return <Skeleton className="h-64 w-full" />;
  // By name as the language sorts it; the API's order puts "ä" after "z".
  const rows = (templates.data ?? []).toSorted((a, b) =>
    a.name.localeCompare(b.name, i18n.resolvedLanguage),
  );

  return (
    <>
      {templates.isError && <FormError message={translateError(errorCode(templates.error))} />}
      {templates.data && rows.length === 0 && (
        <EmptyState
          icon={<LayoutTemplate />}
          title={t("templates.emptyTitle")}
          text={t("templates.emptyText")}
          action={
            <Button className="h-control-touch md:h-control" onClick={() => setCreating(true)}>
              <Plus aria-hidden />
              {t("templates.create")}
            </Button>
          }
        />
      )}
      {rows.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("collections.tabs.templates")}</CardTitle>
            <CardDescription>{t("templates.text")}</CardDescription>
            <CardAction>
              <Button
                variant="outline"
                className="h-control-touch md:h-control-sm"
                onClick={() => setCreating(true)}
              >
                <Plus aria-hidden />
                {t("templates.add")}
              </Button>
            </CardAction>
          </CardHeader>
          <CardContent>
            <ul aria-label={t("collections.tabs.templates")} className="border">
              {rows.map((template) => (
                <li
                  key={template.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center border-t pr-1 first:border-t-0"
                >
                  <Link
                    to="/collections/$id/templates/$templateId"
                    params={{ id: collection.id, templateId: template.id }}
                    className="grid min-h-control-touch grid-cols-[auto_minmax(0,1fr)] items-center gap-2 p-2 outline-none hover:bg-muted focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-inset"
                  >
                    <span
                      aria-hidden
                      className="grid size-7 place-items-center bg-muted [&_svg]:size-4"
                    >
                      <LayoutTemplate />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate type-ui">{template.name}</span>
                      <span className="block truncate text-muted-foreground">
                        {t("blocks.count", { count: template.blocks.length })} ·{" "}
                        {t("templates.changedOn", { date: date(template.updatedAt) })}
                      </span>
                    </span>
                  </Link>
                  <TemplateMenu
                    label={t("templates.actionsFor", { name: template.name })}
                    variant="ghost"
                    onRename={() => setRenaming(template)}
                    onDuplicate={() => void duplicate(() => latest(template.id))}
                    onDelete={() => setDeleting(template)}
                  />
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
      <CreateTemplateDialog
        collectionId={collection.id}
        open={creating}
        onClose={() => setCreating(false)}
      />
      <RenameTemplateDialog
        collectionId={collection.id}
        template={renaming}
        onClose={() => setRenaming(null)}
      />
      <DeleteTemplateDialog
        template={deleting}
        onClose={() => setDeleting(null)}
        onDone={() => {
          setDeleting(null);
          void refresh();
        }}
      />
    </>
  );
}
