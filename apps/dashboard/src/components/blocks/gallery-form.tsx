import type { GalleryBlock } from "@jg/blocks/schema";
import { useTranslation } from "react-i18next";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { ImageSet } from "@/components/form/image-set.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SegmentedControl } from "@/components/form/segmented-control.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { useBlockContext, useFieldProblems } from "./block-context.ts";
import type { FormProps } from "./form-props.ts";

const EMPTY = { de: "", en: "" };

/** Images as a grid or a carousel (design system: BlockForms, Galerie), each with its caption. */
export function GalleryForm({ block, path, onChange }: FormProps<GalleryBlock>) {
  const { t } = useTranslation();
  const { checked, reveal } = useBlockContext();
  const problems = useFieldProblems();
  const layoutId = fieldId(`${path}.layout`);
  const itemsPath = `${path}.items`;

  return (
    <div className="flex flex-col gap-4">
      <PlainField id={layoutId} label={t("blocks.fields.layout")}>
        <SegmentedControl
          id={layoutId}
          labelledBy={`${layoutId}-label`}
          fill={false}
          value={block.layout}
          options={(["grid", "carousel"] as const).map((layout) => ({
            value: layout,
            label: t(`blocks.layouts.${layout}`),
          }))}
          onChange={(layout) => onChange((gallery) => ({ ...gallery, layout }))}
        />
      </PlainField>

      <ImageSet
        path={itemsPath}
        label={t("blocks.gallery.images")}
        items={block.items}
        create={(image) => ({ image, alt: EMPTY, caption: EMPTY })}
        onChange={(update) => onChange((gallery) => ({ ...gallery, items: update(gallery.items) }))}
        chooseText={t("blocks.gallery.chooseText")}
        marked={(_, index) => problems.marked(`${itemsPath}.${index}`)}
        reveal={reveal}
        className="gap-4"
      >
        {(item, index, change) => (
          <div className="grid gap-4 @min-[30rem]:grid-cols-2">
            <LocalizedField
              id={fieldId(`${itemsPath}.${index}.alt`)}
              label={t("imageSet.alt", { number: index + 1 })}
              value={item.alt}
              onChange={(alt) => change({ alt })}
              required
              checked={checked}
              maxLength={200}
              errors={problems.errors(`${itemsPath}.${index}.alt`)}
            />
            <LocalizedField
              id={fieldId(`${itemsPath}.${index}.caption`)}
              label={t("blocks.gallery.caption", { number: index + 1 })}
              value={item.caption}
              onChange={(caption) => change({ caption })}
              maxLength={300}
              errors={problems.errors(`${itemsPath}.${index}.caption`)}
            />
          </div>
        )}
      </ImageSet>
    </div>
  );
}
