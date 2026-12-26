import { CircleAlert, History, RefreshCw, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { useDateFormat } from "@/lib/format/date.ts";
import { BAR_BUTTON } from "./layout.ts";

/** The draft was saved elsewhere: nothing goes out until it is loaded anew. */
export function ConflictAlert({ onReload }: { onReload: () => void }) {
  const { t } = useTranslation();
  return (
    <ActionAlert
      variant="destructive"
      icon={<CircleAlert aria-hidden />}
      title={t("pages.editor.conflictTitle")}
      text={t("pages.editor.conflictText")}
    >
      <Button variant="outline" size="sm" className={BAR_BUTTON} onClick={onReload}>
        <RefreshCw aria-hidden />
        {t("pages.editor.reload")}
      </Button>
    </ActionAlert>
  );
}

/** Offers the copy in this browser of what was never saved (`useDraftBackup`). */
export function BackupAlert({
  offer,
  outdated,
  onRestore,
  onDrop,
}: {
  offer: { at: string };
  outdated: boolean;
  onRestore: () => void;
  onDrop: () => void;
}) {
  const { t } = useTranslation();
  const { recent } = useDateFormat();
  return (
    <ActionAlert
      variant="default"
      icon={<History aria-hidden />}
      title={t("pages.editor.backupTitle", { time: recent(offer.at) })}
      text={outdated ? t("pages.editor.backupOutdated") : t("pages.editor.backupText")}
    >
      <Button variant="outline" size="sm" className={BAR_BUTTON} onClick={onRestore}>
        {t("pages.editor.restore")}
      </Button>
      <Button variant="ghost" size="sm" className={BAR_BUTTON} onClick={onDrop}>
        {t("pages.editor.dropBackup")}
      </Button>
    </ActionAlert>
  );
}

/** An alert with its actions beside it, or below it where the pane is narrow. */
export function ActionAlert({
  variant,
  icon = <TriangleAlert aria-hidden />,
  title,
  text,
  children,
}: {
  variant: "default" | "warning" | "destructive";
  icon?: ReactNode;
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <Alert variant={variant} className="@lg:grid-cols-[auto_minmax(0,1fr)_auto]">
      {icon}
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{text}</AlertDescription>
      <div className="col-start-2 mt-1 flex flex-wrap gap-2 @lg:col-start-3 @lg:row-span-2 @lg:row-start-1 @lg:mt-0 @lg:self-center">
        {children}
      </div>
    </Alert>
  );
}
