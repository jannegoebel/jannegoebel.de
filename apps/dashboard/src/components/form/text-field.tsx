import type { AnyFieldApi } from "@tanstack/react-form";
import { Eye, EyeOff } from "lucide-react";
import { type ComponentProps, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { CONTROL } from "@/components/auth/auth-page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { clearServerError, fieldErrors } from "@/lib/form/server-errors.ts";

type InputProps = Pick<
  ComponentProps<"input">,
  | "type"
  | "autoComplete"
  | "inputMode"
  | "autoCapitalize"
  | "spellCheck"
  | "autoFocus"
  | "maxLength"
>;

/**
 * Label, input, description and error of one form field (design system: Field). Errors show once
 * the field was left or the form sent; a server error goes as soon as the value changes.
 * `reveal` adds the eye that shows a password.
 */
export function TextField({
  field,
  label,
  description,
  reveal = false,
  ...input
}: { field: AnyFieldApi; label: string; description?: string; reveal?: boolean } & InputProps) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  const errors = fieldErrors(field);
  const invalid = errors.length > 0;
  const describedBy = [description && `${field.name}-description`, invalid && `${field.name}-error`]
    .filter(Boolean)
    .join(" ");

  const control = (
    <Input
      id={field.name}
      name={field.name}
      value={field.state.value as string}
      onChange={(event) => {
        clearServerError(field);
        field.handleChange(event.target.value);
      }}
      onBlur={field.handleBlur}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy || undefined}
      className={CONTROL}
      {...input}
      type={reveal && shown ? "text" : input.type}
    />
  );

  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={field.name} className="font-medium">
        {label}
      </FieldLabel>
      {reveal ? (
        <div className="flex">
          <div className="min-w-0 flex-1 [&_input]:border-r-0">{control}</div>
          <Button
            type="button"
            variant="outline"
            className={cn("h-auto w-control-touch md:w-control")}
            aria-label={t(shown ? "form.hidePassword" : "form.showPassword")}
            aria-pressed={shown}
            onClick={() => setShown(!shown)}
          >
            {shown ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </Button>
        </div>
      ) : (
        control
      )}
      {description && !invalid && (
        <FieldDescription id={`${field.name}-description`}>{description}</FieldDescription>
      )}
      <FieldError id={`${field.name}-error`}>{errors[0]}</FieldError>
    </Field>
  );
}
