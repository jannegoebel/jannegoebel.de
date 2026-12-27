import { Check, LoaderCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

/** "Not saved" with a dot, "Saving", and "Saved" once it was. */
export function SaveState({
  saving,
  dirty,
  saved,
}: {
  saving: boolean;
  dirty: boolean;
  saved: boolean;
}) {
  const { t } = useTranslation();
  return (
    <span
      role="status"
      data-slot="save-status"
      className="mr-auto flex items-center gap-1.5 px-2 text-muted-foreground"
    >
      {saving ? (
        <>
          <LoaderCircle aria-hidden className="size-3.5 animate-spin motion-reduce:animate-none" />
          {t("pages.editor.saving")}
        </>
      ) : dirty ? (
        <span className="flex items-center gap-1.5 text-warning">
          <span aria-hidden className="size-1.5 rounded-full bg-warning" />
          {t("pages.editor.unsaved")}
        </span>
      ) : (
        saved && (
          <>
            <Check aria-hidden className="size-3.5 text-success" />
            {t("pages.editor.saved")}
          </>
        )
      )}
    </span>
  );
}
