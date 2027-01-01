import { useTranslation } from "react-i18next";
import { FilterSelect } from "@/components/form/filter-select.tsx";
import type { AuditEventType, AuditOutcome } from "@/lib/api/internal/types.gen.ts";
import { AUDIT_EVENT_TYPES, AUDIT_OUTCOMES, useEventText } from "./event-text.ts";

export type AuditFilter = { type?: AuditEventType; outcome?: AuditOutcome };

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
