import type { ReactNode } from "react";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { FIELD_HEAD } from "@/components/auth/auth-page.tsx";

/** A field with one value for both languages: label, the control, its text or its error. */
export function PlainField({
  id,
  label,
  description,
  error,
  children,
}: {
  id: string;
  label: string;
  description?: ReactNode;
  error?: string;
  children: ReactNode;
}) {
  return (
    <Field data-invalid={error !== undefined || undefined}>
      <div className={FIELD_HEAD}>
        <FieldLabel id={`${id}-label`} htmlFor={id} className="font-medium">
          {label}
        </FieldLabel>
      </div>
      {children}
      {description && error === undefined && <FieldDescription>{description}</FieldDescription>}
      <FieldError>{error}</FieldError>
    </Field>
  );
}
