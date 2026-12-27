import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/_shadcn/ui/dialog.tsx";
import type { Language } from "@jg/content/plain";
import { fieldId } from "./fields.ts";

/**
 * "Not complete yet" (design system: PageDialogs): instead of publishing, every missing field with
 * its place and "Go to field", which closes, switches tab and language and focuses the field.
 */
export function IncompleteDialog<Field extends { path: string; language: Language | null }>({
  text,
  missing,
  placeOf,
  onClose,
  onGo,
}: {
  /** What publishing needs. */
  text: string;
  /** The fields; the dialog is open while there are any. */
  missing: Field[];
  placeOf: (field: Field) => string;
  onClose: () => void;
  onGo: (field: Field) => void;
}) {
  const { t } = useTranslation();
  // Going to a field hands it the focus once the dialog is gone; else it returns to "Publish".
  const target = useRef<string | null>(null);
  const open = missing.length > 0;
  useEffect(() => {
    if (open) target.current = null;
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        showCloseButton={false}
        finalFocus={() => (target.current ? document.getElementById(target.current) : true)}
        className="sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle className="type-card-title">{t("pages.editor.incompleteTitle")}</DialogTitle>
          <DialogDescription>{text}</DialogDescription>
        </DialogHeader>
        <ul className="flex max-h-[50dvh] flex-col overflow-y-auto border">
          {missing.map((field) => {
            const place = placeOf(field);
            return (
              <li
                key={`${field.path}.${field.language}`}
                className="flex items-center justify-between gap-3 border-t px-3 py-1.5 first:border-t-0"
              >
                <span className="min-w-0 wrap-break-word">{place}</span>
                <Button
                  type="button"
                  variant="link"
                  size="xs"
                  className="h-control-touch shrink-0 px-0 md:h-control-xs"
                  aria-label={t("pages.editor.toFieldLabel", { place })}
                  onClick={() => {
                    target.current = fieldId(field.path);
                    onGo(field);
                  }}
                >
                  {t("pages.editor.toField")}
                </Button>
              </li>
            );
          })}
        </ul>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            {t("pages.editor.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
