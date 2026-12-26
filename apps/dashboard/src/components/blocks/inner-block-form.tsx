import type {
  DividerBlock,
  HeadingBlock,
  ImageBlock,
  InnerBlock,
  LinkButtonBlock,
  MarkdownBlock,
  PropertyBlock,
} from "@jg/blocks/schema";
import { slugify } from "@jg/content/plain";
import { useTranslation } from "react-i18next";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { RadioGroup, RadioGroupItem } from "@/components/_shadcn/ui/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/_shadcn/ui/select.tsx";
import { CONTROL, SELECT_CONTROL } from "@/components/auth/auth-page.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { SignalDot } from "@/components/content/signal-dot.tsx";
import { MarkdownField } from "@/components/form/markdown-field.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SegmentedControl } from "@/components/form/segmented-control.tsx";
import { UploadImageField } from "@/components/form/upload-image-field.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useBlockContext, useFieldProblems } from "./block-context.ts";
import type { FormProps } from "./form-props.ts";
import { GalleryForm } from "./gallery-form.tsx";
import { TableForm } from "./table-form.tsx";

/** Every form but columns: what a column's block shows. */
export function InnerBlockForm({ block, path, onChange }: FormProps<InnerBlock>) {
  // Each form changes only its own type; the cast says so.
  const props = { path, onChange: onChange as never };
  switch (block.type) {
    case "markdown":
      return <MarkdownForm block={block} {...props} />;
    case "heading":
      return <HeadingForm block={block} {...props} />;
    case "image":
      return <ImageForm block={block} {...props} />;
    case "gallery":
      return <GalleryForm block={block} {...props} />;
    case "table":
      return <TableForm block={block} {...props} />;
    case "link-button":
      return <LinkButtonForm block={block} {...props} />;
    case "property":
      return <PropertyForm block={block} {...props} />;
    case "divider":
      return <DividerForm block={block} {...props} />;
  }
}

function MarkdownForm({ block, path, onChange }: FormProps<MarkdownBlock>) {
  const { t } = useTranslation();
  const { checked } = useBlockContext();
  const problems = useFieldProblems();
  return (
    <MarkdownField
      id={fieldId(`${path}.source`)}
      label={t("blocks.fields.content")}
      value={block.source}
      onChange={(update) => onChange((current) => ({ ...current, source: update(current.source) }))}
      errors={problems.errors(`${path}.source`)}
      warnings={problems.warnings(`${path}.source`)}
      checked={checked}
    />
  );
}

function HeadingForm({ block, path, onChange }: FormProps<HeadingBlock>) {
  const { t } = useTranslation();
  const { language } = useEditLanguage();
  const { checked } = useBlockContext();
  const problems = useFieldProblems();
  const levelId = fieldId(`${path}.level`);
  const anchor = slugify(block.text[language]) || t(`blocks.anchorFallback.${language}`);
  return (
    <div className="grid gap-4 @min-[30rem]:grid-cols-2">
      <LocalizedField
        id={fieldId(`${path}.text`)}
        label={t("blocks.fields.text")}
        value={block.text}
        onChange={(text) => onChange((current) => ({ ...current, text }))}
        required
        checked={checked}
        maxLength={200}
        errors={problems.errors(`${path}.text`)}
      />
      <PlainField
        id={levelId}
        label={t("blocks.fields.level")}
        description={t("blocks.anchor", { anchor })}
      >
        <SegmentedControl
          id={levelId}
          labelledBy={`${levelId}-label`}
          value={String(block.level) as "2" | "3" | "4"}
          options={(["2", "3", "4"] as const).map((level) => ({
            value: level,
            label: `H${level}`,
          }))}
          onChange={(level) =>
            onChange((current) => ({ ...current, level: Number(level) as 2 | 3 | 4 }))
          }
        />
      </PlainField>
    </div>
  );
}

function ImageForm({ block, path, onChange }: FormProps<ImageBlock>) {
  const { t } = useTranslation();
  const { checked } = useBlockContext();
  const problems = useFieldProblems();
  const widthId = fieldId(`${path}.width`);
  return (
    <div className="grid gap-4 @min-[30rem]:grid-cols-2">
      <UploadImageField
        id={fieldId(`${path}.image`)}
        label={t("blocks.fields.image")}
        error={problems.plain(`${path}.image`)}
        value={block.image}
        onChange={(image) => onChange((current) => ({ ...current, image }))}
      />
      <PlainField id={widthId} label={t("blocks.fields.width")}>
        <SegmentedControl
          id={widthId}
          labelledBy={`${widthId}-label`}
          value={block.width}
          options={(["text", "wide", "full"] as const).map((width) => ({
            value: width,
            label: t(`blocks.widths.${width}`),
          }))}
          onChange={(width) => onChange((current) => ({ ...current, width }))}
        />
      </PlainField>
      <LocalizedField
        id={fieldId(`${path}.alt`)}
        label={t("blocks.fields.alt")}
        value={block.alt}
        onChange={(alt) => onChange((current) => ({ ...current, alt }))}
        required
        checked={checked}
        maxLength={200}
        errors={problems.errors(`${path}.alt`)}
        description={t("blocks.altText")}
      />
      <LocalizedField
        id={fieldId(`${path}.caption`)}
        label={t("blocks.fields.caption")}
        value={block.caption}
        onChange={(caption) => onChange((current) => ({ ...current, caption }))}
        maxLength={300}
        errors={problems.errors(`${path}.caption`)}
      />
    </div>
  );
}

function LinkButtonForm({ block, path, onChange }: FormProps<LinkButtonBlock>) {
  const { t } = useTranslation();
  const { checked } = useBlockContext();
  const problems = useFieldProblems();
  const urlId = fieldId(`${path}.url`);
  const styleId = fieldId(`${path}.style`);
  const urlError = problems.plain(`${path}.url`);
  return (
    <div className="grid gap-4 @min-[30rem]:grid-cols-2">
      <LocalizedField
        id={fieldId(`${path}.label`)}
        label={t("blocks.fields.label")}
        value={block.label}
        onChange={(label) => onChange((current) => ({ ...current, label }))}
        required
        checked={checked}
        maxLength={60}
        errors={problems.errors(`${path}.label`)}
      />
      <PlainField
        id={urlId}
        label={t("blocks.fields.url")}
        description={t("blocks.urlText")}
        error={urlError}
      >
        <Input
          id={urlId}
          inputMode="url"
          className={CONTROL}
          placeholder="https://"
          value={block.url}
          aria-invalid={urlError !== undefined || undefined}
          onChange={(event) =>
            onChange((current) => ({ ...current, url: event.target.value.trim() }))
          }
        />
      </PlainField>
      <div className="@min-[30rem]:col-span-2">
        <PlainField
          id={styleId}
          label={t("blocks.fields.style")}
          description={t("blocks.styleText")}
        >
          <RadioGroup
            id={styleId}
            aria-labelledby={`${styleId}-label`}
            value={block.style}
            onValueChange={(style) =>
              onChange((current) => ({ ...current, style: style as LinkButtonBlock["style"] }))
            }
            className="flex flex-wrap gap-4"
          >
            {(["plain", "accent"] as const).map((style) => (
              <label key={style} className="flex min-h-control-touch items-center gap-2 md:min-h-0">
                <RadioGroupItem value={style} />
                {t(`blocks.styles.${style}`)}
              </label>
            ))}
          </RadioGroup>
        </PlainField>
      </div>
    </div>
  );
}

function PropertyForm({ block, path, onChange }: FormProps<PropertyBlock>) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { definitions } = useBlockContext();
  const problems = useFieldProblems();
  const id = fieldId(`${path}.property`);
  const choices = definitions.filter((definition) => definition.type !== "image");
  const items = Object.fromEntries(
    choices.map((definition) => [definition.id, localized(definition.name)]),
  );
  const known = block.property in items;
  return (
    <PlainField
      id={id}
      label={t("blocks.fields.property")}
      description={known ? t("blocks.propertyText") : t("blocks.propertyGone")}
      error={problems.plain(`${path}.property`)}
    >
      <Select
        value={known ? block.property : null}
        onValueChange={(property) => property && onChange((current) => ({ ...current, property }))}
        items={items}
      >
        <SelectTrigger id={id} className={`w-full ${SELECT_CONTROL}`}>
          <SelectValue placeholder={t("blocks.chooseProperty")} />
        </SelectTrigger>
        <SelectContent>
          {choices.map((definition) => (
            <SelectItem key={definition.id} value={definition.id}>
              {definition.type === "select" && (
                <SignalDot color={definition.options[0]?.color ?? "neutral"} />
              )}
              {localized(definition.name)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </PlainField>
  );
}

function DividerForm({ block, path, onChange }: FormProps<DividerBlock>) {
  const { t } = useTranslation();
  const kindId = fieldId(`${path}.kind`);
  const sizeId = fieldId(`${path}.size`);
  return (
    <div className="grid gap-4 @min-[30rem]:grid-cols-2">
      <PlainField id={kindId} label={t("blocks.fields.kind")}>
        <RadioGroup
          id={kindId}
          aria-labelledby={`${kindId}-label`}
          value={block.kind}
          onValueChange={(kind) =>
            onChange((current) => ({ ...current, kind: kind as DividerBlock["kind"] }))
          }
          className="flex min-h-control-touch flex-wrap items-center gap-4 md:min-h-control"
        >
          {(["line", "space"] as const).map((kind) => (
            <label key={kind} className="flex min-h-control-touch items-center gap-2 md:min-h-0">
              <RadioGroupItem value={kind} />
              {t(`blocks.kinds.${kind}`)}
            </label>
          ))}
        </RadioGroup>
      </PlainField>
      <PlainField id={sizeId} label={t("blocks.fields.size")} description={t("blocks.sizeText")}>
        <SegmentedControl
          id={sizeId}
          labelledBy={`${sizeId}-label`}
          disabled={block.kind === "line"}
          value={block.size}
          options={(["s", "m", "l"] as const).map((size) => ({
            value: size,
            label: size.toUpperCase(),
          }))}
          onChange={(size) => onChange((current) => ({ ...current, size }))}
        />
      </PlainField>
    </div>
  );
}
