import { LANGUAGES, type Language, SIGNAL_COLORS, type SignalColor } from "@jg/content/plain";
import { useMutation } from "@tanstack/react-query";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Checkbox } from "@/components/_shadcn/ui/checkbox.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/_shadcn/ui/select.tsx";
import { Tabs, TabsList, TabsTrigger } from "@/components/_shadcn/ui/tabs.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { CONTROL, FIELD_HEAD } from "@/components/auth/auth-page.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { missingLanguages } from "@/lib/content/localized.ts";
import { SignalDot } from "@/components/content/signal-dot.tsx";
import { SortableList } from "@/components/content/sortable-list.tsx";
import { moved } from "@/lib/content/moved.ts";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { setCollectionPropertiesMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection, PropertyDefinition } from "@/lib/api/internal/types.gen.ts";
import { issuesOf, useCollectionSaved } from "@/lib/content/collection-cache.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { freeId, NEW_PROPERTY } from "./properties.ts";

type SelectProperty = Extract<PropertyDefinition, { type: "select" }>;
type Option = SelectProperty["options"][number];

/** Options not yet saved carry this prefix until they get an id from their label (`NEW_PROPERTY`). */
const NEW_OPTION = "_new-option-";

/** The API's problems with this property, by field: `name.en`, `options.2.label.de`. */
type Errors = Map<string, string>;

/**
 * Name, type and what the type needs of one property, saved on its own. The type is fixed once the
 * property exists; select options have a colour, a label and an order.
 */
export function PropertyEditor({
  collection,
  property,
  onSaved,
  onDelete,
  onDirty,
}: {
  collection: Collection;
  property: PropertyDefinition;
  onSaved: (id: string) => void;
  onDelete: () => void;
  /** Whether the form differs from what is saved, so leaving it can ask first. */
  onDirty: (dirty: boolean) => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const localized = useLocalized();
  const saved = useCollectionSaved();
  const [draft, setDraft] = useState<PropertyDefinition>(property);
  const dirty = JSON.stringify(draft) !== JSON.stringify(property);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<Errors>(new Map());
  const [formError, setFormError] = useState<string | null>(null);
  const save = useMutation(setCollectionPropertiesMutation());
  const isNew = property.id === NEW_PROPERTY;
  const others = collection.properties.filter(({ id }) => id !== property.id);
  const translatable = "translatable" in draft && draft.translatable;
  const errorsAt = (prefix: string) =>
    Object.fromEntries(
      LANGUAGES.flatMap((language) => {
        const message = errors.get(`${prefix}.${language}`);
        return message ? [[language, message]] : [];
      }),
    ) as Partial<Record<Language, string>>;

  /** What the API gets: real ids for new things, one text in both languages where untranslated. */
  const finished = (): PropertyDefinition => {
    const id = isNew
      ? freeId(
          draft.name.de,
          others.map(({ id }) => id),
        )
      : draft.id;
    if (draft.type !== "select") return { ...draft, id };
    const taken = new Set(
      draft.options.filter((option) => !option.id.startsWith(NEW_OPTION)).map(({ id }) => id),
    );
    const options = draft.options.map((option) => {
      const label = draft.translatable
        ? option.label
        : { de: option.label.de, en: option.label.de };
      if (!option.id.startsWith(NEW_OPTION)) return { ...option, label };
      const optionId = freeId(option.label.de, taken);
      taken.add(optionId);
      return { ...option, id: optionId, label };
    });
    return { ...draft, id, options };
  };

  const incomplete = () => {
    const name = missingLanguages(draft.name, true).length > 0;
    const options =
      draft.type === "select" &&
      draft.options.some((option) =>
        draft.translatable
          ? missingLanguages(option.label, true).length > 0
          : !option.label.de.trim(),
      );
    return name || options;
  };

  const submit = async () => {
    setChecked(true);
    setFormError(null);
    if (incomplete()) return;
    const next = finished();
    const list = isNew
      ? [...collection.properties, next]
      : collection.properties.map((each) => (each.id === next.id ? next : each));
    const index = list.findIndex(({ id }) => id === next.id);
    try {
      const { data } = await save.mutateAsync({
        path: { id: collection.id },
        body: { properties: list },
      });
      saved(data);
      setErrors(new Map());
      toast.success(t("properties.saved", { name: localized(next.name) }));
      onSaved(next.id);
    } catch (error) {
      const prefix = `properties.${index}.`;
      const own = new Map(
        [...issuesOf(error)]
          .filter(([path]) => path.startsWith(prefix))
          .map(([path, code]) => [path.slice(prefix.length), issueText(code)]),
      );
      setErrors(own);
      if (own.size === 0) setFormError(translateError(errorCode(error)));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{localized(draft.name) || t("properties.newTitle")}</CardTitle>
        <CardDescription>
          {draft.type === "select"
            ? t("properties.selectSummary", { count: draft.options.length })
            : t(`properties.types.${draft.type}`)}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="property-editor"
          noValidate
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <LocalizedField
            id="property-name"
            label={t("properties.name")}
            value={draft.name}
            onChange={(name) => setDraft({ ...draft, name })}
            required
            checked={checked}
            maxLength={60}
            errors={errorsAt("name")}
          />
          <Field>
            <div className={FIELD_HEAD}>
              <FieldLabel htmlFor="property-type" className="font-medium">
                {t("properties.type")}
              </FieldLabel>
            </div>
            <Input
              id="property-type"
              value={t(`properties.types.${draft.type}`)}
              disabled
              readOnly
              className={CONTROL}
            />
            <FieldDescription>{t("properties.typeFixed")}</FieldDescription>
          </Field>
          {draft.type === "select" && (
            <div className="md:col-span-2">
              <OptionsEditor
                property={draft}
                saved={property.type === "select" ? property.options : []}
                checked={checked}
                errors={errors}
                onChange={(options) => setDraft({ ...draft, options })}
              />
            </div>
          )}
          {(draft.type === "text" || draft.type === "select") && (
            <label className="flex min-h-control-touch items-center gap-2 md:col-span-2 md:min-h-0">
              <Checkbox
                checked={translatable}
                onCheckedChange={(next) => setDraft({ ...draft, translatable: next })}
              />
              {draft.type === "select"
                ? t("properties.labelsTranslatable")
                : t("properties.textTranslatable")}
            </label>
          )}
          <div className="md:col-span-2">
            <FormError message={formError} />
          </div>
        </form>
      </CardContent>
      <CardFooter className="flex-wrap justify-between gap-2">
        <Button variant="destructive" className="h-control-touch md:h-control" onClick={onDelete}>
          <Trash2 aria-hidden />
          {isNew ? t("properties.discard") : t("properties.delete")}
        </Button>
        <Button
          type="submit"
          form="property-editor"
          className="h-control-touch md:h-control"
          disabled={save.isPending}
        >
          {t("collections.save")}
        </Button>
      </CardFooter>
    </Card>
  );
}

let counter = 0;

/** The options of a select: grip, colour, label in the page's language, delete; "Option" adds. */
function OptionsEditor({
  property,
  saved,
  checked,
  errors,
  onChange,
}: {
  property: SelectProperty;
  /** The options as stored: deleting one of them asks first, a new one goes at once. */
  saved: Option[];
  checked: boolean;
  errors: Errors;
  onChange: (options: Option[]) => void;
}) {
  const { t } = useTranslation();
  const { language: editLanguage, setLanguage } = useEditLanguage();
  const [deleting, setDeleting] = useState<Option | null>(null);
  const language: Language = property.translatable ? editLanguage : "de";
  const options = property.options;
  const nameOf = (option: Option) => option.label[language] || t("properties.unnamedOption");
  const update = (id: string, change: Partial<Option>) =>
    onChange(options.map((option) => (option.id === id ? { ...option, ...change } : option)));
  const drop = (id: string) => onChange(options.filter((option) => option.id !== id));

  return (
    <Field>
      <div className={FIELD_HEAD}>
        <FieldLabel className="font-medium">{t("properties.options")}</FieldLabel>
        {property.translatable && (
          <Tabs value={editLanguage} onValueChange={(next) => setLanguage(next as Language)}>
            <TabsList aria-label={t("localized.languages", { field: t("properties.options") })}>
              {LANGUAGES.map((each) => (
                <TabsTrigger key={each} value={each} className="px-2">
                  {each.toUpperCase()}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        )}
      </div>
      {options.length > 0 && (
        <SortableList
          items={options.map((option) => ({ ...option, name: nameOf(option) }))}
          onMove={(from, to) => onChange(moved(options, from, to))}
          className="flex flex-col gap-1"
        >
          {(option, grip) => {
            const index = options.findIndex(({ id }) => id === option.id);
            const error =
              errors.get(`options.${index}.label.${language}`) ??
              (checked && !option.label[language].trim() ? t("form.required") : undefined);
            return (
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1">
                  {grip}
                  <ColorSelect
                    value={option.color}
                    label={t("properties.colorOf", { name: nameOf(option) })}
                    onChange={(color) => update(option.id, { color })}
                  />
                  <Input
                    value={option.label[language]}
                    onChange={(event) =>
                      update(option.id, {
                        label: { ...option.label, [language]: event.target.value },
                      })
                    }
                    aria-label={t("properties.optionLabel", { position: index + 1 })}
                    aria-invalid={error ? true : undefined}
                    lang={language}
                    maxLength={60}
                    className={cn(CONTROL, "min-w-0 flex-1")}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="size-control-touch md:size-control"
                    aria-label={t("properties.deleteOptionLabel", { name: nameOf(option) })}
                    onClick={() =>
                      saved.some(({ id }) => id === option.id)
                        ? setDeleting(option)
                        : drop(option.id)
                    }
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
                {error && <FieldError className="pl-10 md:pl-8">{error}</FieldError>}
              </div>
            );
          }}
        </SortableList>
      )}
      <div>
        <Button
          type="button"
          variant="outline"
          size="xs"
          className="h-control-touch md:h-control-xs"
          onClick={() =>
            onChange([
              ...options,
              { id: `${NEW_OPTION}${(counter += 1)}`, label: { de: "", en: "" }, color: "neutral" },
            ])
          }
        >
          <Plus aria-hidden />
          {t("properties.addOption")}
        </Button>
      </div>
      <FieldDescription>{t("properties.optionsText")}</FieldDescription>
      <ActionDialog
        open={deleting !== null}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("properties.deleteOptionQuestion", { name: deleting ? nameOf(deleting) : "" })}
        description={t("properties.deleteText")}
        action={t("properties.deleteOption")}
        destructive
        onAction={() => {
          if (deleting) drop(deleting.id);
          setDeleting(null);
        }}
      />
    </Field>
  );
}

/** The six signal colours as a select whose trigger shows the dot. */
function ColorSelect({
  value,
  label,
  onChange,
}: {
  value: SignalColor;
  label: string;
  onChange: (color: SignalColor) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select value={value} onValueChange={(next) => next && onChange(next as SignalColor)}>
      <SelectTrigger
        aria-label={label}
        className="w-14 shrink-0 justify-between data-[size=default]:h-control-touch md:w-12 md:data-[size=default]:h-control"
      >
        <SignalDot color={value} />
      </SelectTrigger>
      <SelectContent>
        {SIGNAL_COLORS.map((color) => (
          <SelectItem key={color} value={color}>
            <SignalDot color={color} />
            {t(`properties.colors.${color}`)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
