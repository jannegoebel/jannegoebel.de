import type { Block } from "@jg/blocks/schema";
import { useTranslation } from "react-i18next";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useBlockContext } from "./block-context.ts";

/** A line about what a block holds, for its row; empty when it holds nothing yet. */
export function useBlockSummary(): (block: Block) => string {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { language } = useEditLanguage();
  const { definitions } = useBlockContext();

  const parts = (block: Block): string[] => {
    switch (block.type) {
      case "markdown":
        return [
          block.source[language]
            .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
            .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
            .replace(/^\s*(?:[-*+>]|#{1,6})\s+/gm, "")
            .replace(/[*_`]/g, "")
            .replace(/\s+/g, " ")
            .trim(),
        ];
      case "heading":
        return [`H${block.level}`, block.text[language]];
      case "image":
        return [block.alt[language], t(`blocks.widths.${block.width}`)];
      case "gallery":
        return [
          t("blocks.images", { count: block.items.length }),
          t(`blocks.layouts.${block.layout}`),
        ];
      case "table":
        return [
          t("blocks.columnCount", { count: block.rows[0]?.length ?? 0 }),
          t("blocks.rowCount", { count: block.rows.length }),
        ];
      case "link-button":
        return [block.label[language], t(`blocks.styles.${block.style}`)];
      case "property": {
        const definition = definitions.find(({ id }) => id === block.property);
        return [definition ? localized(definition.name) : t("blocks.propertyMissing")];
      }
      case "columns":
        return [
          t("blocks.columnCount", { count: block.columns.length }),
          t("blocks.count", { count: block.columns.flat().length }),
        ];
      case "divider":
        return block.kind === "line"
          ? [t("blocks.kinds.line")]
          : [t("blocks.kinds.space"), block.size.toUpperCase()];
    }
  };
  return (block) => parts(block).filter(Boolean).join(" · ");
}
