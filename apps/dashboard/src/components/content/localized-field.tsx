import { LANGUAGES, type Language, type Localized } from "@jg/content/plain";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { Textarea } from "@/components/_shadcn/ui/textarea.tsx";
import { CONTROL, FIELD_HEAD } from "@/components/auth/auth-page.tsx";
import { Optional } from "@/components/form/optional.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { missingLanguages } from "@/lib/content/localized.ts";
import { useEditLanguage } from "./edit-language-context.ts";

type FrameProps = {
  id: string;
  label: string;
  value: Localized<string>;
  description?: ReactNode;
  errors?: Partial<Record<Language, string>>;
  warnings?: Partial<Record<Language, string>>;
  required?: boolean;
  /** Says beside the label that the field may stay empty. */
  optional?: boolean;
  checked?: boolean;
  /** Something beside the tabs, e.g. a toggle that belongs to the field. */
  action?: ReactNode;
};

/**
 * What every `Localized` field has around its input: label, DE/EN tabs, and below it the text or
 * the problem. A language that still lacks its text carries the `warning` dot. `checked` shows what
 * is missing once the form was sent; `errors` are the API's, per language; `warnings` are other
 * reasons a language is not ready, e.g. an image without alt text.
 */
export function LocalizedFrame({
  id,
  label,
  value,
  description,
  errors = {},
  warnings = {},
  required = false,
  optional = false,
  checked = false,
  action,
  onLabelClick,
  children,
  below,
  className,
}: FrameProps & {
  /** For an input a `<label>` cannot focus; it is named by `<id>-label` then. */
  onLabelClick?: () => void;
  children: (input: { language: Language; invalid: boolean; describedBy?: string }) => ReactNode;
  /** Actions that belong to the input. */
  below?: ReactNode;
  className?: string;
}) {
  const { t } = useTranslation();
  const { language } = useEditLanguage();
  const missing = missingLanguages(value, required && checked);
  const half = missingLanguages(value, false);
  const missingText = (each: Language) =>
    half.includes(each) ? t(`localized.missing.${each}`) : t("form.required");
  const otherLanguage = language === "de" ? "en" : "de";
  // The language shown first, then the other one, which only its tab would show otherwise.
  const problem = (each: Language) =>
    errors[each] ?? (missing.includes(each) ? missingText(each) : warnings[each]);
  const own = problem(language);
  const error = own ?? problem(otherLanguage);
  const invalid = own !== undefined;

  return (
    <Field data-invalid={invalid || undefined} className={className}>
      <div className={FIELD_HEAD}>
        {onLabelClick ? (
          <span id={`${id}-label`} className="font-medium" onClick={onLabelClick}>
            {label} {optional && <Optional />}
          </span>
        ) : (
          <FieldLabel htmlFor={id} className="font-medium">
            {label}
            {optional && <Optional />}
          </FieldLabel>
        )}
        <div className="flex items-center gap-2">
          {action}
          <LanguageTabs
            label={label}
            marked={LANGUAGES.filter((each) => problem(each) !== undefined)}
          />
        </div>
      </div>
      {children({
        language,
        invalid,
        describedBy:
          error !== undefined ? `${id}-error` : description ? `${id}-description` : undefined,
      })}
      {description && error === undefined && (
        <FieldDescription id={`${id}-description`}>{description}</FieldDescription>
      )}
      <FieldError
        id={`${id}-error`}
        className={cn(!errors[language] && !errors[otherLanguage] && "text-warning")}
      >
        {error}
      </FieldError>
      {below}
    </Field>
  );
}

/**
 * A `Localized` text (design system: LocalizedField): the input of the language chosen for the
 * whole page, one line or a text area.
 */
export function LocalizedField({
  onChange,
  rows,
  maxLength,
  disabled,
  placeholder,
  ...frame
}: FrameProps & {
  onChange: (next: Localized<string>) => void;
  /** A text area with that many rows instead of one line. */
  rows?: number;
  maxLength?: number;
  disabled?: boolean;
  /** Per language, e.g. what an empty field falls back to. */
  placeholder?: Partial<Localized<string>>;
}) {
  const { id, value } = frame;
  return (
    <LocalizedFrame {...frame}>
      {({ language, invalid, describedBy }) => {
        const control = {
          id,
          value: value[language],
          onChange: (event: { target: { value: string } }) =>
            onChange({ ...value, [language]: event.target.value }),
          "aria-invalid": invalid || undefined,
          "aria-describedby": describedBy,
          lang: language,
          maxLength,
          disabled,
          placeholder: placeholder?.[language],
        };
        return rows ? (
          <Textarea
            rows={rows}
            // The text area grows with its text, from the height of its rows.
            style={{ minHeight: `calc(${rows}lh + 1rem + 2px)` }}
            className="font-mono max-md:type-input-mobile md:type-ui"
            {...control}
          />
        ) : (
          <Input className={cn(CONTROL)} {...control} />
        );
      }}
    </LocalizedFrame>
  );
}

/**
 * The DE/EN tabs of a field: they switch the language of the whole page. A language in `marked`
 * carries the `warning` dot.
 */
export function LanguageTabs({ label, marked }: { label: string; marked: readonly Language[] }) {
  const { t } = useTranslation();
  const { language, setLanguage } = useEditLanguage();
  return (
    <Tabs value={language} onValueChange={(next) => setLanguage(next as Language)}>
      <TabsList aria-label={t("localized.languages", { field: label })}>
        {LANGUAGES.map((each) => (
          <TabsTrigger key={each} value={each} className="relative px-2">
            {each.toUpperCase()}
            {marked.includes(each) && (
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
  );
}
