import { useTranslation } from "react-i18next";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { CONTROL } from "@/components/auth/auth-page.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { useDateFormat } from "@/lib/format/date.ts";
import { dayProblem } from "@/lib/modules/effective-date.ts";

const ID = "legal-effective-date";

/**
 * "Publish" (design system: LegalDialogs): asks for the day the text is as of, from the last
 * version's to today.
 */
export function LegalPublishDialog({
  open,
  name,
  day,
  onDay,
  today,
  last,
  error,
  busy,
  onClose,
  onPublish,
}: {
  open: boolean;
  /** Of the text, e.g. "Datenschutz". */
  name: string;
  /** `2026-12-20`; empty while it is being typed. */
  day: string;
  onDay: (day: string) => void;
  today: string;
  /** The day of the last version, if there is one. */
  last: string | null;
  /** What the API said about the day. */
  error: string | null;
  busy: boolean;
  onClose: () => void;
  onPublish: () => void;
}) {
  const { t } = useTranslation();
  const format = useDateFormat();
  const problem = dayProblem(day, { last, today });
  const texts = {
    required: t("form.required"),
    before_last: t("legalPages.beforeLast", { date: last && format.day(last) }),
    future: t("legalPages.inFuture"),
  };
  const shown = problem ? texts[problem] : (error ?? undefined);
  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => !next && onClose()}
      title={t("legalPages.publishQuestion", { name })}
      description={t("legalPages.publishText")}
      action={t("pages.editor.publish")}
      busy={busy || problem !== null}
      onAction={() => problem === null && !busy && onPublish()}
    >
      <PlainField
        id={ID}
        label={t("legalPages.effectiveDate")}
        description={last && t("legalPages.lastVersion", { date: format.day(last) })}
        error={shown}
      >
        <Input
          id={ID}
          type="date"
          value={day}
          min={last ?? undefined}
          max={today}
          onChange={(event) => onDay(event.target.value)}
          aria-invalid={shown !== undefined || undefined}
          aria-describedby={shown !== undefined ? `${ID}-error` : undefined}
          className={CONTROL}
        />
      </PlainField>
    </ActionDialog>
  );
}
