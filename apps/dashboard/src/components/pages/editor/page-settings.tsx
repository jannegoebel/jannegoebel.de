import { TEXT_LIMITS } from "@jg/content";
import { type Language, type Localized, PROPERTY_LIMITS, pathOf } from "@jg/content/plain";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/_shadcn/ui/select.tsx";
import { CONTROL, SELECT_CONTROL } from "@/components/auth/auth-page.tsx";
import { PreviousSlugs } from "@/components/collections/previous-slugs.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { SignalDot } from "@/components/content/signal-dot.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SegmentedControl } from "@/components/form/segmented-control.tsx";
import { UploadImageField } from "@/components/form/upload-image-field.tsx";
import { config } from "@/config.ts";
import type {
  Collection,
  PageContent,
  PageMeta,
  PagePreviousSlug,
  PropertyDefinition,
} from "@/lib/api/internal/types.gen.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { fieldId } from "./fields.ts";

export type SubpageMeta = Extract<PageMeta, { slug: unknown }>;

/** The API's problems by path with language, e.g. `meta.slug.en`, as texts. */
export type FieldErrors = Record<string, string>;

/** "No value" in a select; option ids are slugs, which never have an underscore. */
const NONE = "_none";

const errorsOf = (errors: FieldErrors, path: string): Partial<Record<Language, string>> => ({
  de: errors[`${path}.de`],
  en: errors[`${path}.en`],
});

/**
 * The Settings tab (design system: PageSubpageSettings): metadata, properties and SEO as cards.
 * Everything belongs to the draft. A singleton has only title and SEO. Two columns by the width
 * of the pane it stands in, not the window's.
 */
export function PageSettings({
  collection,
  content,
  onMeta,
  onProperty,
  errors,
  checked,
  publishedSlug,
  previousSlugs,
  onRemovePreviousSlug,
}: {
  collection: Collection;
  content: PageContent;
  onMeta: (change: Partial<SubpageMeta>) => void;
  onProperty: (id: string, value: unknown) => void;
  errors: FieldErrors;
  /** Publishing was tried: empty required fields show too. */
  checked: boolean;
  /** The slug visitors know, to say that changing it redirects. */
  publishedSlug: Localized<string> | null;
  previousSlugs: PagePreviousSlug[];
  onRemovePreviousSlug: (entryId: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { language } = useEditLanguage();
  const meta = content.meta;
  const subpage = "slug" in meta ? meta : null;
  const host = new URL(config.websiteUrl).host;
  const slugPath = (slug: string) => pathOf(language, collection.slug[language], slug);
  const movedFrom =
    subpage && publishedSlug?.[language] && publishedSlug[language] !== subpage.slug[language]
      ? slugPath(publishedSlug[language])
      : null;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>{t("pages.settings.meta")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 @lg:grid-cols-2">
          <LocalizedField
            id={fieldId("meta.title")}
            label={t("pages.settings.title")}
            value={meta.title}
            onChange={(title) => onMeta({ title })}
            required
            checked={checked}
            maxLength={TEXT_LIMITS.title}
            errors={errorsOf(errors, "meta.title")}
          />
          {subpage && (
            <>
              <LocalizedField
                id={fieldId("meta.slug")}
                label={t("pages.settings.slug")}
                value={subpage.slug}
                onChange={(slug) => onMeta({ slug })}
                required
                checked={checked}
                maxLength={80}
                errors={errorsOf(errors, "meta.slug")}
                description={
                  <>
                    {host}
                    {slugPath(subpage.slug[language])}
                    {movedFrom && (
                      <>
                        <br />
                        {t("pages.settings.slugRedirect", { path: movedFrom })}
                      </>
                    )}
                  </>
                }
              />
              {previousSlugs.length > 0 && (
                <div className="@lg:col-span-2">
                  <PreviousSlugs previousSlugs={previousSlugs} onRemove={onRemovePreviousSlug} />
                </div>
              )}
              <div className="@lg:col-span-2">
                <LocalizedField
                  id={fieldId("meta.teaser")}
                  label={t("pages.settings.teaser")}
                  value={subpage.teaser}
                  onChange={(teaser) => onMeta({ teaser })}
                  checked={checked}
                  rows={2}
                  maxLength={TEXT_LIMITS.teaser}
                  errors={errorsOf(errors, "meta.teaser")}
                  description={t("pages.settings.teaserText")}
                />
              </div>
              <PlainField
                id={fieldId("meta.publishedAt")}
                label={t("pages.settings.publishedAt")}
                description={t("pages.settings.publishedAtText")}
                error={errors["meta.publishedAt"]}
              >
                <Input
                  id={fieldId("meta.publishedAt")}
                  type="date"
                  className={CONTROL}
                  value={subpage.publishedAt ?? ""}
                  onChange={(event) => onMeta({ publishedAt: event.target.value || null })}
                />
              </PlainField>
              <UploadImageField
                label={t("pages.settings.cover")}
                value={subpage.cover}
                onChange={(cover) => onMeta({ cover })}
              />
            </>
          )}
        </CardContent>
      </Card>
      {subpage && collection.properties.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>{t("pages.settings.properties")}</CardTitle>
            <CardDescription>{t("pages.settings.propertiesText")}</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 @lg:grid-cols-2">
            {collection.properties.map((definition) => (
              <PropertyField
                key={definition.id}
                definition={definition}
                value={content.properties[definition.id]}
                onChange={(value) => onProperty(definition.id, value)}
                error={errors[`properties.${definition.id}`]}
                errors={errorsOf(errors, `properties.${definition.id}`)}
                cardImage={collection.listSettings?.cardImage === definition.id}
              />
            ))}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t("pages.settings.seo")}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 @lg:grid-cols-2">
          <LocalizedField
            id={fieldId("meta.seoTitle")}
            label={t("pages.settings.seoTitle")}
            value={meta.seoTitle}
            onChange={(seoTitle) => onMeta({ seoTitle })}
            maxLength={TEXT_LIMITS.seoTitle}
            placeholder={meta.title}
            errors={errorsOf(errors, "meta.seoTitle")}
            description={t("pages.settings.seoTitleText")}
          />
          <LocalizedField
            id={fieldId("meta.seoDescription")}
            label={t("pages.settings.seoDescription")}
            value={meta.seoDescription}
            onChange={(seoDescription) => onMeta({ seoDescription })}
            rows={2}
            maxLength={TEXT_LIMITS.seoDescription}
            placeholder={subpage?.teaser}
            errors={errorsOf(errors, "meta.seoDescription")}
            description={
              subpage
                ? t("pages.settings.seoDescriptionText")
                : t("pages.settings.seoDescriptionTextSingleton")
            }
          />
          <UploadImageField
            label={t("pages.settings.ogImage")}
            description={
              subpage ? t("pages.settings.ogImageText") : t("pages.settings.ogImageTextSingleton")
            }
            value={meta.ogImage}
            onChange={(ogImage) => onMeta({ ogImage })}
          />
        </CardContent>
      </Card>
    </>
  );
}

/** One property of the collection, by its type; an empty value is left out of the draft. */
function PropertyField({
  definition,
  value,
  onChange,
  error,
  errors,
  cardImage,
}: {
  definition: PropertyDefinition;
  value: unknown;
  onChange: (value: unknown) => void;
  error?: string;
  errors: Partial<Record<Language, string>>;
  cardImage: boolean;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const id = fieldId(`properties.${definition.id}`);
  const label = localized(definition.name);

  switch (definition.type) {
    case "text":
      if (definition.translatable) {
        return (
          <LocalizedField
            id={id}
            label={label}
            value={(value as Localized<string> | undefined) ?? { de: "", en: "" }}
            onChange={(next) => onChange(next.de === "" && next.en === "" ? undefined : next)}
            maxLength={PROPERTY_LIMITS.text}
            errors={errors}
          />
        );
      }
      return (
        <PlainField id={id} label={label} error={error}>
          <Input
            id={id}
            className={CONTROL}
            maxLength={PROPERTY_LIMITS.text}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value || undefined)}
          />
        </PlainField>
      );
    case "select": {
      const items = {
        [NONE]: t("pages.settings.noValue"),
        ...Object.fromEntries(
          definition.options.map((option) => [option.id, localized(option.label)]),
        ),
      };
      return (
        <PlainField id={id} label={label} error={error}>
          <Select
            value={typeof value === "string" ? value : NONE}
            onValueChange={(next) => onChange(!next || next === NONE ? undefined : next)}
            items={items}
          >
            <SelectTrigger id={id} className={`w-full ${SELECT_CONTROL}`}>
              <SelectValue>
                {(selected: string) => {
                  const option = definition.options.find(({ id: each }) => each === selected);
                  return option ? (
                    <span className="flex items-center gap-2">
                      <SignalDot color={option.color} />
                      {localized(option.label)}
                    </span>
                  ) : (
                    items[NONE]
                  );
                }}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NONE}>{items[NONE]}</SelectItem>
              {definition.options.map((option) => (
                <SelectItem key={option.id} value={option.id}>
                  <SignalDot color={option.color} />
                  {localized(option.label)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </PlainField>
      );
    }
    case "date":
      return (
        <PlainField id={id} label={label} error={error}>
          <Input
            id={id}
            type="date"
            className={CONTROL}
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value || undefined)}
          />
        </PlainField>
      );
    case "url":
      return (
        <PlainField id={id} label={label} error={error}>
          <Input
            id={id}
            type="url"
            inputMode="url"
            className={CONTROL}
            placeholder="https://"
            value={typeof value === "string" ? value : ""}
            onChange={(event) => onChange(event.target.value.trim() || undefined)}
          />
        </PlainField>
      );
    case "number":
      return (
        <PlainField id={id} label={label} error={error}>
          <NumberInput
            id={id}
            value={typeof value === "number" ? value : undefined}
            onChange={onChange}
          />
        </PlainField>
      );
    case "boolean": {
      // Three choices, because "no" shows on the website and "no value" does not.
      const current = value === true ? "yes" : value === false ? "no" : NONE;
      return (
        <PlainField id={id} label={label} error={error}>
          <SegmentedControl
            id={id}
            labelledBy={`${id}-label`}
            invalid={error !== undefined}
            value={current}
            options={[
              { value: NONE, label: t("pages.settings.noValue") },
              { value: "yes", label: t("pages.settings.yes") },
              { value: "no", label: t("pages.settings.no") },
            ]}
            onChange={(next) => onChange(next === "yes" ? true : next === "no" ? false : undefined)}
          />
        </PlainField>
      );
    }
    case "image":
      return (
        <UploadImageField
          label={label}
          description={cardImage ? t("pages.settings.cardImage") : undefined}
          value={typeof value === "string" ? value : null}
          onChange={(next) => onChange(next ?? undefined)}
        />
      );
  }
}

/**
 * A number as typed: the text stays while it is no number yet ("-", "1,"), the draft gets the
 * number or nothing. A reset of the draft mounts the tab anew.
 */
function NumberInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
}) {
  const [text, setText] = useState(value === undefined ? "" : String(value));
  return (
    <Input
      id={id}
      inputMode="decimal"
      className={CONTROL}
      value={text}
      onChange={(event) => {
        setText(event.target.value);
        const next = Number(event.target.value.trim().replace(",", "."));
        onChange(event.target.value.trim() !== "" && Number.isFinite(next) ? next : undefined);
      }}
    />
  );
}
