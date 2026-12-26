import { useTranslation } from "react-i18next";
import { ActionDialog } from "@/components/account/action-dialog.tsx";

/** Asks before a page or a form is left with changes that were not saved. */
export function LeaveDialog({
  open,
  title,
  text,
  onStay,
  onLeave,
}: {
  open: boolean;
  title: string;
  text: string;
  onStay: () => void;
  onLeave: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => !next && onStay()}
      title={title}
      description={text}
      cancel={t("modules.stay")}
      action={t("pages.editor.leave")}
      destructive
      onAction={onLeave}
    />
  );
}
