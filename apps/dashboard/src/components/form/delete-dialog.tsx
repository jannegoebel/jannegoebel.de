import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** Asks before something is deleted for good. It names what goes; `children` can show it. */
export function DeleteDialog({
  open,
  title,
  text,
  onClose,
  onDelete,
  finalFocus,
  children,
}: {
  open: boolean;
  title: string;
  text: string;
  onClose: () => void;
  /** Deletes it; what it throws shows as a message. */
  onDelete: () => Promise<void>;
  finalFocus?: Parameters<typeof ActionDialog>[0]["finalFocus"];
  children?: ReactNode;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      await onDelete();
    } catch (error) {
      toast.error(translateError(errorCode(error)));
    }
    setBusy(false);
    onClose();
  }

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={title}
      description={text}
      action={t("modules.delete")}
      destructive
      busy={busy}
      onAction={() => void run()}
      finalFocus={finalFocus}
    >
      {children}
    </ActionDialog>
  );
}
