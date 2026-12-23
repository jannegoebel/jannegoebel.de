import type { AnyFieldApi } from "@tanstack/react-form";
import { Field, FieldError, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/_shadcn/ui/select.tsx";
import { SELECT_CONTROL } from "@/components/auth/auth-page.tsx";
import { clearServerError, fieldErrors } from "@/lib/form/server-errors.ts";

/** A choice from a short, fixed list (design system: Select), as a field of a form. */
export function SelectField<Value extends string>({
  field,
  label,
  options,
}: {
  field: AnyFieldApi;
  label: string;
  options: { value: Value; label: string }[];
}) {
  const errors = fieldErrors(field);
  const labels = Object.fromEntries(options.map(({ value, label }) => [value, label]));
  return (
    <Field data-invalid={errors.length > 0 || undefined}>
      <FieldLabel htmlFor={field.name} className="font-medium">
        {label}
      </FieldLabel>
      <Select
        value={field.state.value as Value}
        onValueChange={(value) => {
          clearServerError(field);
          if (value) field.handleChange(value);
        }}
        items={labels}
      >
        <SelectTrigger id={field.name} className={`w-full ${SELECT_CONTROL}`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError>{errors[0]}</FieldError>
    </Field>
  );
}
