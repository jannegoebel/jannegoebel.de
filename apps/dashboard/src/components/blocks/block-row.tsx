import { useDraggable, useDroppable } from "@dnd-kit/core";
import { BLOCK_TYPES } from "@jg/blocks/registry";
import { type Block, COLUMN_BLOCK_LIMIT, type ColumnsBlock } from "@jg/blocks/schema";
import {
  CornerDownRight,
  CornerUpLeft,
  Copy,
  EllipsisVertical,
  GripVertical,
  Trash2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { AddBlockMenu } from "./add-block-menu.tsx";
import { useFieldProblems } from "./block-context.ts";
import type { DropData } from "./block-drag.ts";
import { BlockForm } from "./block-form.tsx";
import { accepts, columnKey, type ListKey, PAGE, pathOf, type Place } from "./block-tree.ts";
import { useBlockRows } from "./block-rows-context.ts";
import { BLOCK_ICONS } from "./block-types.tsx";
import { useBlockSummary } from "./use-block-summary.ts";

/** The rows of one list, the page or a column (design system: BlockList). */
export function BlockRowList({ list, blocks }: { list: ListKey; blocks: Block[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {blocks.map((block, index) => (
        <BlockRow
          key={block.id}
          block={block}
          place={{ list, index }}
          last={index === blocks.length - 1}
        />
      ))}
    </ul>
  );
}

/** Grip, type and content, menu; the form opens below. A columns block shows its columns always. */
function BlockRow({ block, place, last }: { block: Block; place: Place; last: boolean }) {
  const { t } = useTranslation();
  const rows = useBlockRows();
  const { list, index } = place;
  const path = pathOf(rows.blocks, place);
  const name = rows.nameOf(block, place);
  const open = rows.open === block.id;
  const data: DropData = { kind: "row", list, index };
  const { setNodeRef } = useDroppable({ id: block.id, data });
  const {
    attributes,
    listeners,
    setActivatorNodeRef,
    setNodeRef: setDragRef,
  } = useDraggable({
    id: block.id,
    data: place,
  });
  const dragging = rows.dragged?.id === block.id;
  const gap = rows.gap?.list === list ? rows.gap.index : null;

  return (
    <li ref={setNodeRef} className="relative">
      {gap === index && <GapLine className="-top-1" />}
      {last && gap === index + 1 && <GapLine className="-bottom-1" />}
      <div
        role="group"
        id={fieldId(path)}
        tabIndex={-1}
        aria-label={name}
        className={cn(
          "scroll-my-4 border border-border outline-none focus-visible:ring-1 focus-visible:ring-ring",
          open && "border-primary ring-1 ring-primary focus-visible:ring-primary",
          dragging && "opacity-40",
        )}
      >
        <div ref={setDragRef} className="flex items-center gap-1 p-1">
          <button
            type="button"
            ref={setActivatorNodeRef}
            {...attributes}
            {...listeners}
            aria-label={t("sortable.move", { name })}
            className="grid size-control-touch shrink-0 cursor-grab touch-none place-items-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring/50 md:size-control [&_svg]:size-4"
          >
            <GripVertical aria-hidden />
          </button>
          <button
            type="button"
            aria-expanded={open}
            aria-label={name}
            aria-describedby={`${fieldId(path)}-summary`}
            onClick={() => rows.onToggle(block.id)}
            className="flex min-h-control-touch min-w-0 flex-1 items-center gap-2 text-left outline-none focus-visible:ring-1 focus-visible:ring-ring/50"
          >
            <RowText block={block} path={path} />
          </button>
          <RowMenu block={block} place={place} name={name} />
        </div>
        {rows.opened.has(block.id) && (
          // Forms arrange themselves by the width they have here, not by the window's.
          <div hidden={!open} className="@container border-t border-border p-3">
            <BlockForm
              block={block}
              path={path}
              onChange={(update) => rows.onUpdate(block.id, update)}
            />
          </div>
        )}
        {block.type === "columns" && <Columns block={block} />}
      </div>
    </li>
  );
}

const GapLine = ({ className }: { className: string }) => (
  <span
    aria-hidden
    data-slot="gap-line"
    className={cn("absolute inset-x-0 z-10 h-0.5 bg-primary", className)}
  />
);

/** Icon, type and summary of a row, with the dot when something inside is missing. */
function RowText({ block, path }: { block: Block; path: string }) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const problems = useFieldProblems();
  const summary = useBlockSummary();
  const Icon = BLOCK_ICONS[block.type];
  return (
    <>
      <span className="grid size-8 shrink-0 place-items-center bg-muted [&_svg]:size-4">
        <Icon aria-hidden />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="flex items-center gap-1.5 font-medium">
          {localized(BLOCK_TYPES[block.type].label)}
          {problems.marked(path) && (
            <>
              <span aria-hidden className="size-1.5 rounded-full bg-warning" />
              <span className="sr-only">{t("localized.missingMark")}</span>
            </>
          )}
        </span>
        <span id={`${fieldId(path)}-summary`} className="truncate text-muted-foreground">
          {summary(block)}
        </span>
      </span>
    </>
  );
}

/** What follows the pointer: the row alone. */
export function DraggedRow({ block, path }: { block: Block; path: string }) {
  return (
    <div
      data-slot="dragged-row"
      className="flex cursor-grabbing items-center gap-1 border border-border bg-background p-1 shadow-menu"
    >
      <span className="grid size-control-touch shrink-0 place-items-center text-muted-foreground md:size-control [&_svg]:size-4">
        <GripVertical aria-hidden />
      </span>
      <div className="flex min-h-control-touch min-w-0 flex-1 items-center gap-2">
        <RowText block={block} path={path} />
      </div>
    </div>
  );
}

function RowMenu({ block, place, name }: { block: Block; place: Place; name: string }) {
  const { t } = useTranslation();
  const { blocks, onDuplicate, onRemove, onMove } = useBlockRows();
  const inColumn = place.list !== PAGE;
  const parent = blocks.findIndex(
    (each) => each.type === "columns" && place.list.startsWith(`${each.id}:`),
  );
  const columnsBlocks = blocks.flatMap((each, index) =>
    each.type === "columns" ? [{ block: each, number: index + 1 }] : [],
  );
  const targets =
    block.type === "columns"
      ? []
      : columnsBlocks.flatMap((columns) =>
          columns.block.columns.flatMap((column, index) => {
            const list = columnKey(columns.block.id, index);
            const label = t("blocks.column", { number: index + 1 });
            return list === place.list
              ? []
              : [
                  {
                    to: { list, index: column.length },
                    // Which columns block, once there are several.
                    label:
                      columnsBlocks.length > 1
                        ? t("blocks.moveIntoOf", { number: columns.number, column: label })
                        : t("blocks.moveInto", { column: label }),
                  },
                ];
          }),
        );
  // A copy goes into the same list; a block that is not in it yet tells whether there is room.
  const room = accepts(blocks, place.list, { ...block, id: "" });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className="size-control-touch md:size-control"
            aria-label={t("blocks.actions", { name })}
          />
        }
      >
        <EllipsisVertical aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-56">
        <DropdownMenuItem disabled={!room} onClick={() => onDuplicate(block, place)}>
          <Copy aria-hidden />
          {t("blocks.duplicate")}
        </DropdownMenuItem>
        {(inColumn || targets.length > 0) && <DropdownMenuSeparator />}
        {inColumn && (
          <DropdownMenuItem
            disabled={!accepts(blocks, PAGE, block)}
            onClick={() => onMove(block, { list: PAGE, index: parent + 1 })}
          >
            <CornerUpLeft aria-hidden />
            {t("blocks.moveOut")}
          </DropdownMenuItem>
        )}
        {targets.map(({ to, label }) => (
          <DropdownMenuItem
            key={to.list}
            disabled={!accepts(blocks, to.list, block)}
            onClick={() => onMove(block, to)}
          >
            <CornerDownRight aria-hidden />
            {label}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => onRemove(block, place)}>
          <Trash2 aria-hidden />
          {t("blocks.remove")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Columns({ block }: { block: ColumnsBlock }) {
  return (
    <div className="flex flex-col gap-3 border-t border-border p-2">
      {block.columns.map((blocks, index) => (
        <Column key={index} list={columnKey(block.id, index)} number={index + 1} blocks={blocks} />
      ))}
    </div>
  );
}

/** One column: always there, so there is a target for dragging, even while it is empty. */
function Column({ list, number, blocks }: { list: ListKey; number: number; blocks: Block[] }) {
  const { t } = useTranslation();
  const rows = useBlockRows();
  const data: DropData = { kind: "column", list };
  const { setNodeRef } = useDroppable({ id: list, data });
  const name = t("blocks.column", { number });
  const full = blocks.length >= COLUMN_BLOCK_LIMIT;
  const target = rows.gap?.list === list;
  const refuses = rows.dragged !== null && !accepts(rows.blocks, list, rows.dragged);
  return (
    <section
      ref={setNodeRef}
      aria-label={name}
      className={cn(
        "flex flex-col gap-1.5 border-l-2 border-border pl-2",
        target && "border-primary",
        refuses && "opacity-40",
      )}
    >
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="text-muted-foreground">
          {full ? t("blocks.columnFull", { column: name }) : name}
        </h3>
        <AddBlockMenu
          inColumn
          variant="ghost"
          disabled={full}
          label={t("blocks.addTo", { column: name })}
          className="h-control-touch md:h-control-sm"
          onAdd={(block) => rows.onAdd(list, block)}
        />
      </div>
      {blocks.length > 0 ? (
        <BlockRowList list={list} blocks={blocks} />
      ) : (
        <p
          className={cn(
            "grid min-h-control-lg place-items-center border border-dashed border-border text-muted-foreground",
            target && "border-solid border-primary text-foreground",
          )}
        >
          {t(target ? "blocks.dropHere" : "blocks.emptyColumn")}
        </p>
      )}
    </section>
  );
}
