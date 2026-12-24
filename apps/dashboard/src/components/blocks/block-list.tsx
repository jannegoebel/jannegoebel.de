import { BLOCK_TYPES } from "@jg/blocks/registry";
import type { Block } from "@jg/blocks/schema";
import { ArrowDown, ArrowUp, Blocks, Copy, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/_shadcn/ui/card.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { AddBlockMenu } from "./add-block-menu.tsx";
import { useBlockContext, useFieldProblems } from "./block-context.ts";
import { BlockForm } from "./block-form.tsx";
import { BLOCK_ICONS, copyBlock, ICON_ACTION, moved } from "./block-types.tsx";

/**
 * The Content tab (design system: PageSubpageContent): one card per block with its type, place
 * and the actions up, down, duplicate and delete, its form inside; "Block" (+) below. Deleting
 * asks nothing, the toast brings it back.
 *
 * `onBlocks` gets an update and the path whose API problems it makes stale.
 */
export function BlockList({
  blocks,
  onBlocks,
}: {
  blocks: Block[];
  onBlocks: (update: (blocks: Block[]) => Block[], touched: string) => void;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { focus } = useBlockContext();
  const problems = useFieldProblems();

  const add = (block: Block) => {
    onBlocks((current) => [...current, block], "blocks");
    focus(`blocks.${blocks.length}`);
  };

  function remove(index: number) {
    const removed = blocks[index]!;
    onBlocks((current) => current.filter((block) => block.id !== removed.id), "blocks");
    toast(t("blocks.removed", { type: localized(BLOCK_TYPES[removed.type].label) }), {
      action: {
        label: t("imageField.undo"),
        onClick: () =>
          onBlocks((current) => {
            const next = [...current];
            next.splice(Math.min(index, next.length), 0, removed);
            return next;
          }, "blocks"),
      },
    });
  }

  const add_ = <AddBlockMenu<Block> onAdd={add} className="h-control-touch md:h-control-sm" />;

  if (blocks.length === 0) {
    return (
      <EmptyState
        icon={<Blocks />}
        title={t("pages.editor.noBlocks")}
        text={t("pages.editor.noBlocksText")}
        action={add_}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {blocks.map((block, index) => {
        const path = `blocks.${index}`;
        const Icon = BLOCK_ICONS[block.type];
        const type = localized(BLOCK_TYPES[block.type].label);
        const name = t("blocks.named", { type, number: index + 1 });
        return (
          <Card
            key={block.id}
            id={fieldId(path)}
            tabIndex={-1}
            size="sm"
            aria-label={name}
            role="group"
            className="outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <CardHeader className="flex items-center gap-3">
              <span className="grid size-8 shrink-0 place-items-center bg-muted text-muted-foreground [&_svg]:size-4">
                <Icon aria-hidden />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <CardTitle className="flex items-center gap-1.5">
                  {type}
                  {problems.marked(path) && (
                    <>
                      <span aria-hidden className="size-1.5 rounded-full bg-warning" />
                      <span className="sr-only">{t("localized.missingMark")}</span>
                    </>
                  )}
                </CardTitle>
                <CardDescription>
                  {t("pages.editor.blockOf", { number: index + 1, count: blocks.length })}
                </CardDescription>
              </div>
              <div className="flex shrink-0">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={ICON_ACTION}
                  aria-label={t("blocks.up", { name })}
                  disabled={index === 0}
                  onClick={() => onBlocks((current) => moved(current, index, -1), "blocks")}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={ICON_ACTION}
                  aria-label={t("blocks.down", { name })}
                  disabled={index === blocks.length - 1}
                  onClick={() => onBlocks((current) => moved(current, index, 1), "blocks")}
                >
                  <ArrowDown aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={ICON_ACTION}
                  aria-label={t("blocks.duplicate", { name })}
                  onClick={() => {
                    onBlocks((current) => {
                      const next = [...current];
                      next.splice(index + 1, 0, copyBlock(block));
                      return next;
                    }, "blocks");
                    focus(`blocks.${index + 1}`);
                  }}
                >
                  <Copy aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  className={ICON_ACTION}
                  aria-label={t("blocks.remove", { name })}
                  onClick={() => remove(index)}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              <BlockForm
                block={block}
                path={path}
                onChange={(update) =>
                  onBlocks(
                    (current) =>
                      current.map((each) => (each.id === block.id ? update(each) : each)),
                    path,
                  )
                }
              />
            </CardContent>
          </Card>
        );
      })}
      <div>{add_}</div>
    </div>
  );
}
