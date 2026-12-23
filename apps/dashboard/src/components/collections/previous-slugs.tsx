import { pathOf } from "@jg/content/plain";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Field, FieldDescription, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { removeCollectionPreviousSlugMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { PreviousSlug } from "@/lib/api/internal/types.gen.ts";
import { useCollectionSaved } from "@/lib/content/collection-cache.ts";
import { useDateFormat } from "@/lib/format/date.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/**
 * "Redirects from": every old address with its date and "Remove". Removing asks nothing; the toast
 * offers "Undo", and the address goes only once the toast does, since nothing can bring it back.
 */
export function PreviousSlugs({
  previousSlugs,
  remove,
}: {
  previousSlugs: PreviousSlug[];
  remove: { collection: string };
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { date } = useDateFormat();
  const saved = useCollectionSaved();
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const removal = useMutation(removeCollectionPreviousSlugMutation());
  const shown = previousSlugs.filter(({ id }) => !hidden.has(id));
  const toggle = (id: string, hide: boolean) =>
    setHidden((current) => {
      const next = new Set(current);
      if (hide) next.add(id);
      else next.delete(id);
      return next;
    });

  const start = (entry: PreviousSlug) => {
    toggle(entry.id, true);
    let undone = false;
    const commit = () => {
      if (undone) return;
      removal.mutate(
        { path: { id: remove.collection, entryId: entry.id } },
        {
          onSuccess: ({ data }) => saved(data),
          onError: (failure) => {
            toggle(entry.id, false);
            toast.error(translateError(errorCode(failure)));
          },
        },
      );
    };
    toast(t("previousSlugs.removed", { path: pathOf(entry.language, entry.slug) }), {
      action: {
        label: t("previousSlugs.undo"),
        onClick: () => {
          undone = true;
          toggle(entry.id, false);
        },
      },
      onAutoClose: commit,
      onDismiss: commit,
    });
  };

  if (shown.length === 0) return null;
  return (
    <Field>
      <FieldLabel className="font-medium">{t("previousSlugs.title")}</FieldLabel>
      <ul className="flex flex-col border">
        {shown.map((entry) => (
          <li
            key={entry.id}
            className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t px-3 py-1.5 first:border-t-0"
          >
            <code className="min-w-0 wrap-anywhere">{pathOf(entry.language, entry.slug)}</code>
            <span className="text-muted-foreground">
              {t("previousSlugs.since", { date: date(entry.createdAt) })}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="ml-auto h-control-touch md:h-control-xs"
              aria-label={t("previousSlugs.removeLabel", {
                path: pathOf(entry.language, entry.slug),
              })}
              onClick={() => start(entry)}
            >
              {t("previousSlugs.remove")}
            </Button>
          </li>
        ))}
      </ul>
      <FieldDescription>{t("previousSlugs.text")}</FieldDescription>
    </Field>
  );
}
