import { useTranslation } from "react-i18next";
import { Field, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/_shadcn/ui/select.tsx";
import { SELECT_CONTROL } from "@/components/auth/auth-page.tsx";
import type { AuditEventType, AuditOutcome } from "@/lib/api/internal/types.gen.ts";
import { AUDIT_EVENT_TYPES, AUDIT_OUTCOMES, useEventText } from "./event-text.ts";

export type AuditFilter = { type?: AuditEventType; outcome?: AuditOutcome };

const ALL = "all";

/** Event and outcome, side by side; "Alle" leaves a filter out. */
export function AuditFilters({
  filter,
  onChange,
}: {
  filter: AuditFilter;
  onChange: (filter: AuditFilter) => void;
}) {
  const { t } = useTranslation();
  const text = useEventText();
  return (
    <div className="grid max-w-lg grid-cols-2 gap-2">
      <FilterSelect
        id="audit-type"
        label={t("auditLog.event")}
        value={filter.type}
        options={AUDIT_EVENT_TYPES.map((type) => ({ value: type, label: text.title(type) }))}
        onChange={(type) => onChange({ ...filter, type })}
      />
      <FilterSelect
        id="audit-outcome"
        label={t("auditLog.outcome")}
        value={filter.outcome}
        options={AUDIT_OUTCOMES.map((outcome) => ({
          value: outcome,
          label: text.outcome(outcome),
        }))}
        onChange={(outcome) => onChange({ ...filter, outcome })}
      />
    </div>
  );
}

function FilterSelect<Value extends string>({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: Value | undefined;
  options: { value: Value; label: string }[];
  onChange: (value: Value | undefined) => void;
}) {
  const { t } = useTranslation();
  const labels: Record<string, string> = {
    [ALL]: t("auditLog.all"),
    ...Object.fromEntries(options.map((option) => [option.value, option.label])),
  };
  return (
    <Field>
      <FieldLabel htmlFor={id} className="font-medium">
        {label}
      </FieldLabel>
      <Select
        value={value ?? ALL}
        onValueChange={(next) => onChange(next && next !== ALL ? (next as Value) : undefined)}
        items={labels}
      >
        <SelectTrigger id={id} className={`w-full min-w-0 ${SELECT_CONTROL}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ALL}>{labels[ALL]}</SelectItem>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}
