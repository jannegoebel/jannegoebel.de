import { LANGUAGES, type Language, type Localized } from "@jg/content/plain";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { Textarea } from "@/components/_shadcn/ui/textarea.tsx";
import { CONTROL, FIELD_HEAD } from "@/components/auth/auth-page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { missingLanguages } from "@/lib/content/localized.ts";
import { useEditLanguage } from "./edit-language-context.ts";

/**
 * A `Localized` text (design system: LocalizedField): label, DE/EN tabs, the input of the language
 * chosen for the whole page. A language that still lacks its text carries the `warning` dot.
 * `checked` shows what is missing once the form was sent; `errors` are the API's, per language.
 */
export function LocalizedField({
  id,
  label,
  value,
  onChange,
  description,
  errors = {},
  required = false,
  checked = false,
  rows,
  maxLength,
  disabled,
  action,
  placeholder,
}: {
  id: string;
  label: string;
  value: Localized<string>;
  onChange: (next: Localized<string>) => void;
  description?: ReactNode;
  errors?: Partial<Record<Language, string>>;
  required?: boolean;
  checked?: boolean;
  /** A text area with that many rows instead of one line. */
  rows?: number;
  maxLength?: number;
  disabled?: boolean;
  /** Something beside the tabs, e.g. a toggle that belongs to the field. */
  action?: ReactNode;
  /** Per language, e.g. what an empty field falls back to. */
  placeholder?: Partial<Localized<string>>;
}) {
  const { t } = useTranslation();
  const { language, setLanguage } = useEditLanguage();
  const missing = missingLanguages(value, required && checked);
  const half = missingLanguages(value, false);
  const missingText = (each: Language) =>
    half.includes(each) ? t(`localized.missing.${each}`) : t("form.required");
  const otherLanguage = language === "de" ? "en" : "de";
  // The language shown first, then the other one, which only its tab would show otherwise.
  const own = errors[language] ?? (missing.includes(language) ? missingText(language) : undefined);
  const elsewhere =
    errors[otherLanguage] ??
    (missing.includes(otherLanguage) ? missingText(otherLanguage) : undefined);
  const error = own ?? elsewhere;
  const invalid = own !== undefined;
  const control = {
    id,
    value: value[language],
    onChange: (event: { target: { value: string } }) =>
      onChange({ ...value, [language]: event.target.value }),
    "aria-invalid": invalid || undefined,
    "aria-describedby":
      error !== undefined ? `${id}-error` : description ? `${id}-description` : undefined,
    lang: language,
    maxLength,
    disabled,
    placeholder: placeholder?.[language],
  };

  return (
    <Field data-invalid={invalid || undefined}>
      <div className={FIELD_HEAD}>
        <FieldLabel htmlFor={id} className="font-medium">
          {label}
        </FieldLabel>
        <div className="flex items-center gap-2">
          {action}
          <Tabs value={language} onValueChange={(next) => setLanguage(next as Language)}>
            <TabsList aria-label={t("localized.languages", { field: label })}>
              {LANGUAGES.map((each) => (
                <TabsTrigger key={each} value={each} className="relative px-2">
                  {each.toUpperCase()}
                  {(missing.includes(each) || errors[each]) && (
                    <>
                      <span
                        aria-hidden
                        className="absolute top-0.5 right-0.5 size-1.5 rounded-full bg-warning"
                      />
                      <span className="sr-only">{t("localized.missingMark")}</span>
                    </>
                  )}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        </div>
      </div>
      {rows ? (
        <Textarea rows={rows} className="font-mono type-input-mobile md:type-ui" {...control} />
      ) : (
        <Input className={cn(CONTROL)} {...control} />
      )}
      {description && error === undefined && (
        <FieldDescription id={`${id}-description`}>{description}</FieldDescription>
      )}
      <FieldError
        id={`${id}-error`}
        className={cn(!errors[language] && !errors[otherLanguage] && "text-warning")}
      >
        {error}
      </FieldError>
    </Field>
  );
}
