import { BLOCK_TYPES } from "@jg/blocks/registry";
import { Blocks } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/_shadcn/ui/card.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import type { PageContent } from "@/lib/api/internal/types.gen.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { fieldId } from "./fields.ts";

/**
 * The Content tab for now: one card per block with its type and place, the `warning` dot where
 * something is missing. The forms inside, moving and adding come with the block forms.
 */
export function BlockHeads({
  blocks,
  marked,
}: {
  blocks: PageContent["blocks"];
  /** Indexes of blocks with a missing field. */
  marked: Set<number>;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  if (blocks.length === 0) {
    return (
      <EmptyState
        icon={<Blocks />}
        title={t("pages.editor.noBlocks")}
        text={t("pages.editor.noBlocksText")}
      />
    );
  }
  return (
    <div className="flex flex-col gap-4">
      {blocks.map((block, index) => (
        <Card
          key={block.id}
          id={fieldId(`blocks.${index}`)}
          tabIndex={-1}
          size="sm"
          className="outline-none focus-visible:ring-1 focus-visible:ring-ring"
        >
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              {localized(BLOCK_TYPES[block.type].label)}
              {marked.has(index) && (
                <>
                  <span aria-hidden className="size-1.5 rounded-full bg-warning" />
                  <span className="sr-only">{t("localized.missingMark")}</span>
                </>
              )}
            </CardTitle>
            <CardDescription>
              {t("pages.editor.blockOf", { number: index + 1, count: blocks.length })}
            </CardDescription>
          </CardHeader>
        </Card>
      ))}
    </div>
  );
}
