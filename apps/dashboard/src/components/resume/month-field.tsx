import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/_shadcn/ui/select.tsx";
import { CONTROL, SELECT_CONTROL } from "@/components/auth/auth-page.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import type { MonthValue } from "@/lib/modules/resume-entry.ts";

const MONTHS = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, "0"));

/** A month as a choice and a year to type, which is quicker than a calendar for one long ago. */
export function MonthField({
  id,
  label,
  value,
  onChange,
  error,
  disabled = false,
  children,
}: {
  id: string;
  label: string;
  value: MonthValue;
  onChange: (value: MonthValue) => void;
  error?: string;
  /** Neither can be set, and nothing shows. */
  disabled?: boolean;
  /** What belongs to the month, below it. */
  children?: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const name = new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: "long" });
  const names = Object.fromEntries(
    MONTHS.map((month) => [month, name.format(new Date(2000, Number(month) - 1))]),
  );
  const invalid = error === undefined ? undefined : true;
  const describedBy = error === undefined ? undefined : `${id}-error`;
  return (
    <PlainField id={id} label={label} error={error}>
      <div className="grid grid-cols-[minmax(0,3fr)_minmax(4.5rem,2fr)] gap-2">
        <Select
          value={disabled || !value.month ? null : value.month}
          onValueChange={(month) => month && onChange({ ...value, month })}
          items={names}
          disabled={disabled}
        >
          <SelectTrigger
            id={id}
            aria-label={t("resume.monthOf", { field: label })}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className={`w-full ${SELECT_CONTROL}`}
          >
            <SelectValue placeholder={disabled ? "–" : t("resume.month")} />
          </SelectTrigger>
          <SelectContent>
            {MONTHS.map((month) => (
              <SelectItem key={month} value={month}>
                {names[month]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={disabled ? "" : value.year}
          onChange={(event) => onChange({ ...value, year: event.target.value })}
          disabled={disabled}
          inputMode="numeric"
          maxLength={4}
          autoComplete="off"
          placeholder={disabled ? undefined : t("resume.year")}
          aria-label={t("resume.yearOf", { field: label })}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          className={CONTROL}
        />
      </div>
      {children}
    </PlainField>
  );
}
