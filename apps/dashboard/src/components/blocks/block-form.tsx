import type { Block, ColumnsBlock, InnerBlock } from "@jg/blocks/schema";
import { ColumnsForm } from "./columns-form.tsx";
import type { FormProps } from "./form-props.ts";
import { InnerBlockForm } from "./inner-block-form.tsx";

/** The form of a block by its type (design system: BlockForms). */
export function BlockForm({ block, path, onChange }: FormProps<Block>) {
  if (block.type === "columns") {
    return (
      <ColumnsForm
        block={block}
        path={path}
        onChange={onChange as FormProps<ColumnsBlock>["onChange"]}
      />
    );
  }
  return (
    <InnerBlockForm
      block={block}
      path={path}
      onChange={onChange as FormProps<InnerBlock>["onChange"]}
    />
  );
}
