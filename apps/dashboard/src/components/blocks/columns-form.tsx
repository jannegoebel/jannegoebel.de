import { COLUMN_BLOCK_LIMIT, type ColumnsBlock } from "@jg/blocks/schema";
import { useTranslation } from "react-i18next";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SegmentedControl } from "@/components/form/segmented-control.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import type { FormProps } from "./form-props.ts";

/**
 * Two or three columns; their blocks stand in the list below (design system: BlockList). Fewer
 * columns move the blocks of the last one into the one before, so nothing is lost.
 */
export function ColumnsForm({ block, path, onChange }: FormProps<ColumnsBlock>) {
  const { t } = useTranslation();
  const id = fieldId(`${path}.columns`);
  const [, second = [], third = []] = block.columns;
  const tooMany = second.length + third.length > COLUMN_BLOCK_LIMIT;

  const setCount = (count: "2" | "3") =>
    onChange((current) => {
      const [first = [], middle = [], last] = current.columns;
      if (count === "3" && !last) return { ...current, columns: [first, middle, []] };
      if (count === "2" && last) return { ...current, columns: [first, [...middle, ...last]] };
      return current;
    });

  return (
    <PlainField
      id={id}
      label={t("blocks.fields.columns")}
      description={tooMany ? t("blocks.tooManyToMerge", { count: COLUMN_BLOCK_LIMIT }) : undefined}
    >
      <SegmentedControl
        id={id}
        labelledBy={`${id}-label`}
        fill={false}
        value={String(block.columns.length) as "2" | "3"}
        options={[
          { value: "2", label: "2", disabled: tooMany },
          { value: "3", label: "3" },
        ]}
        onChange={setCount}
      />
    </PlainField>
  );
}
