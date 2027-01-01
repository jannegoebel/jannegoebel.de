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

const ALL = "all";

/** Narrows a list to one of a few values; "Alle" leaves the filter out. */
export function FilterSelect<Value extends string>({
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
