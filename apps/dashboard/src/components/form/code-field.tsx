import type { AnyFieldApi } from "@tanstack/react-form";
import { Field, FieldError, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { clearServerError, fieldErrors } from "@/lib/form/server-errors.ts";

export const CODE_LENGTH = 6;

/**
 * Six cells for a code from a mail (design system: PageSignInCode). One real input lies over them,
 * so the keyboard offers the code from the mail and pasting fills every cell. `onComplete` runs
 * with the last digit.
 */
export function CodeField({
  field,
  label,
  onComplete,
}: {
  field: AnyFieldApi;
  label: string;
  onComplete: () => void;
}) {
  const value = field.state.value as string;
  const errors = fieldErrors(field);
  const invalid = errors.length > 0;

  return (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={field.name} className="font-medium">
        {label}
      </FieldLabel>
      <div className="group/code relative">
        <input
          id={field.name}
          name={field.name}
          value={value}
          onChange={(event) => {
            const digits = event.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
            clearServerError(field);
            field.handleChange(digits);
            if (digits.length === CODE_LENGTH) onComplete();
          }}
          onBlur={field.handleBlur}
          autoComplete="one-time-code"
          inputMode="numeric"
          pattern="\d*"
          maxLength={CODE_LENGTH}
          autoFocus
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${field.name}-error` : undefined}
          // Invisible but there: it takes the focus, the keyboard and the paste.
          className="absolute inset-0 z-10 w-full cursor-text opacity-0"
        />
        <div aria-hidden className="flex gap-2">
          {Array.from({ length: CODE_LENGTH }, (_, index) => (
            <span
              key={index}
              data-active={index === Math.min(value.length, CODE_LENGTH - 1) || undefined}
              className={cn(
                "grid h-11 min-w-0 flex-1 place-items-center border text-base",
                invalid ? "border-destructive" : "border-input",
                "dark:bg-input/30 group-has-focus-visible/code:data-active:border-ring group-has-focus-visible/code:data-active:ring-1 group-has-focus-visible/code:data-active:ring-ring/50",
              )}
            >
              {value[index] ?? ""}
            </span>
          ))}
        </div>
      </div>
      <FieldError id={`${field.name}-error`}>{errors[0]}</FieldError>
    </Field>
  );
}
