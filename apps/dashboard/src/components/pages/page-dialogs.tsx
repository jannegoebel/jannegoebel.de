import { useMutation, useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  deletePageMutation,
  listVersionsOptions,
  unpublishPageMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Page } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

type PageRef = { id: string; title: string };

type DialogProps = {
  /** The page asked about; the dialog is open while there is one. */
  page: PageRef | null;
  /** Something has to finish first, e.g. saving. */
  waiting?: boolean;
  onClose: () => void;
};

/** "Unpublish": the page leaves the website; draft and versions stay. */
export function UnpublishPageDialog({
  page,
  waiting = false,
  onClose,
  onDone,
  onFailed,
}: DialogProps & { onDone: (page: Page) => void; onFailed?: (failure: unknown) => void }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const unpublish = useMutation(unpublishPageMutation());
  return (
    <ActionDialog
      open={page !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t("pages.unpublishQuestion", { title: page?.title })}
      description={t("pages.unpublishText")}
      action={t("pages.unpublish")}
      destructive
      busy={waiting || unpublish.isPending}
      onAction={() =>
        page &&
        unpublish.mutate(
          { path: { id: page.id } },
          {
            onSuccess: ({ data }) => {
              toast.success(t("pages.unpublished"));
              onDone(data);
            },
            onError: (failure) => {
              onClose();
              onFailed?.(failure);
              toast.error(translateError(errorCode(failure)));
            },
          },
        )
      }
    />
  );
}

/** "Delete": names what goes, with the number of versions. */
export function DeletePageDialog({
  page,
  waiting = false,
  onClose,
  onDone,
}: DialogProps & { onDone: () => void }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const remove = useMutation(deletePageMutation());
  const versions = useQuery({
    ...listVersionsOptions({ path: { id: page?.id ?? "" } }),
    enabled: page !== null,
    select: (result) => result.data.length,
  });
  return (
    <ActionDialog
      open={page !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t("pages.deleteQuestion", { title: page?.title })}
      description={t("pages.deleteText", { count: versions.data ?? 0 })}
      action={t("pages.delete")}
      destructive
      busy={waiting || remove.isPending || versions.isPending}
      onAction={() =>
        page &&
        remove.mutate(
          { path: { id: page.id } },
          {
            onSuccess: () => {
              toast.success(t("pages.deleted", { title: page.title }));
              onDone();
            },
            onError: (failure) => {
              onClose();
              toast.error(translateError(errorCode(failure)));
            },
          },
        )
      }
    />
  );
}
