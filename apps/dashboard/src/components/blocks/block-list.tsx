import {
  type Collision,
  DndContext,
  type DragCancelEvent,
  type DragEndEvent,
  type DragMoveEvent,
  DragOverlay,
  type DragStartEvent,
  getClientRect,
  KeyboardSensor,
  MeasuringStrategy,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { BLOCK_TYPES } from "@jg/blocks/registry";
import { type Block, PAGE_BLOCK_LIMIT } from "@jg/blocks/schema";
import { Blocks } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { FieldError } from "@/components/_shadcn/ui/field.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { AddBlockMenu } from "./add-block-menu.tsx";
import { useBlockContext } from "./block-context.ts";
import { atPointer, nearestGap, pastNeighbours, placeIn } from "./block-drag.ts";
import { BlockRowList, DraggedRow } from "./block-row.tsx";
import { BlockRowsContext } from "./block-rows-context.ts";
import {
  blockAt,
  blocksIn,
  insertBlock,
  landing,
  type ListKey,
  moveBlock,
  PAGE,
  pathOf,
  type Place,
  placeOf,
  removeBlock,
  updateBlock,
} from "./block-tree.ts";
import { copyBlock } from "./block-types.tsx";

const nothing = () => undefined;
const SILENT = {
  onDragStart: nothing,
  onDragOver: nothing,
  onDragEnd: nothing,
  onDragCancel: nothing,
};

/**
 * The Content tab (design system: BlockList): one row per block, its form below it, one open at a
 * time. Blocks move by their grip, within the page and into columns and out of them; the keyboard
 * sorts within a list, the row's menu leads into the others. Duplicating and deleting ask nothing,
 * the toast takes them back.
 *
 * `onBlocks` gets an update and the path whose API problems it makes stale. `open` is the block
 * whose form shows; the preview outlines it.
 */
export function BlockList({
  blocks,
  onBlocks,
  open,
  onOpen,
}: {
  blocks: Block[];
  onBlocks: (update: (blocks: Block[]) => Block[], touched: string) => void;
  open: string | null;
  onOpen: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const { errors, focus, reveal } = useBlockContext();
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const [dragged, setDragged] = useState<Block | null>(null);
  const [gap, setGap] = useState<Place | null>(null);
  // For screen readers. dnd-kit announces only the row under the pointer, not the gap.
  const [said, setSaid] = useState("");

  const show = (id: string) => {
    onOpen(id);
    setOpened((current) => (current.has(id) ? current : new Set(current).add(id)));
  };

  // "Go to field" and new blocks open the block they lead to.
  useEffect(() => {
    const block = reveal && blockAt(blocks, reveal.path);
    if (block) show(block.id);
    // Only a new request opens; the blocks changing does not.
  }, [reveal]);

  const typeOf = (block: Block) => localized(BLOCK_TYPES[block.type].label);
  const listName = (list: ListKey) =>
    t("blocks.column", { number: Number(list.split(":").at(-1)) + 1 });
  const nameOf = (block: Block, { list, index }: Place) =>
    list === PAGE
      ? t("blocks.named", { type: typeOf(block), number: index + 1 })
      : t("blocks.inColumn", { type: typeOf(block), number: index + 1, column: listName(list) });

  /** Inserts a block, opens it and gives it the focus. */
  const insert = (block: Block, place: Place) => {
    onBlocks((current) => insertBlock(current, place, block), "blocks");
    focus(pathOf(blocks, place));
  };

  const undoable = (message: string, undo: (blocks: Block[]) => Block[]) =>
    toast(message, {
      action: { label: t("imageField.undo"), onClick: () => onBlocks(undo, "blocks") },
    });

  /** After the open block if it is in this list, on the page also when it is in one's column. */
  function onAdd(list: ListKey, block: Block) {
    const place = open === null ? null : placeOf(blocks, open);
    const around =
      place && list === PAGE && place.list !== PAGE
        ? placeOf(blocks, place.list.split(":")[0]!)
        : place;
    const index = around?.list === list ? around.index + 1 : blocksIn(blocks, list).length;
    insert(block, { list, index });
  }

  function onDuplicate(block: Block, { list, index }: Place) {
    const copy = copyBlock(block);
    insert(copy, { list, index: index + 1 });
    undoable(t("blocks.duplicated", { type: typeOf(block) }), (current) =>
      removeBlock(current, copy.id),
    );
  }

  function onRemove(block: Block, place: Place) {
    onBlocks((current) => removeBlock(current, block.id), "blocks");
    // The focus goes to the row that takes its place, or the last one.
    const left = blocksIn(blocks, place.list).length - 1;
    if (left > 0) {
      focus(pathOf(blocks, { ...place, index: Math.min(place.index, left - 1) }), false);
    }
    undoable(t("blocks.removed", { type: typeOf(block) }), (current) =>
      insertBlock(current, place, block),
    );
  }

  function onMove(block: Block, to: Place) {
    const next = moveBlock(blocks, block.id, to);
    onBlocks((current) => moveBlock(current, block.id, to), "blocks");
    focus(pathOf(next, placeOf(next, block.id)!), false);
  }

  const sensors = useSensors(
    // A few pixels first, so a tap on the grip is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: pastNeighbours }),
  );
  /** The gap under the pointer, or `null` right beside the block itself. */
  const gapAt = (id: string, collisions: Collision[] | null): Place | null => {
    const place = placeIn(collisions);
    const from = placeOf(blocks, id);
    if (!place || !from) return null;
    const to = landing(blocks, id, place);
    return to.list === from.list && to.index === from.index ? null : place;
  };
  const nameById = (id: string) => {
    const place = placeOf(blocks, id);
    return place ? nameOf(blocksIn(blocks, place.list)[place.index]!, place) : "";
  };
  /** Where a dragged block is, or was left, in words. */
  const where = (key: "over" | "dropped", id: string, at: Place | null) => {
    const from = placeOf(blocks, id)!;
    const to = at ? landing(blocks, id, at) : from;
    const words = {
      name: nameById(id),
      position: to.index + 1,
      count: blocksIn(blocks, to.list).length + (to.list === from.list ? 0 : 1),
    };
    return to.list === from.list
      ? t(`sortable.${key}`, words)
      : t(`blocks.${key}`, {
          ...words,
          list: to.list === PAGE ? t("blocks.page") : listName(to.list),
        });
  };
  const onDragStart = ({ active }: DragStartEvent) => {
    const id = String(active.id);
    const place = placeOf(blocks, id);
    if (!place) return;
    setDragged(blocksIn(blocks, place.list)[place.index]!);
    setSaid(t("sortable.picked", { name: nameById(id) }));
  };
  const onDragMove = ({ active, collisions }: DragMoveEvent) => {
    const id = String(active.id);
    const next = gapAt(id, collisions);
    if (gap?.list === next?.list && gap?.index === next?.index) return;
    setGap(next);
    setSaid(where("over", id, next));
  };
  const onDragEnd = ({ active, collisions }: DragEndEvent) => {
    const id = String(active.id);
    const to = gapAt(id, collisions);
    setDragged(null);
    setGap(null);
    setSaid(where("dropped", id, to));
    if (to) onBlocks((current) => moveBlock(current, id, to), "blocks");
  };
  const onDragCancel = ({ active }: DragCancelEvent) => {
    setDragged(null);
    setGap(null);
    setSaid(t("sortable.cancelled", { name: nameById(String(active.id)) }));
  };

  const add = (
    <AddBlockMenu
      onAdd={(block) => onAdd(PAGE, block)}
      disabled={blocks.length >= PAGE_BLOCK_LIMIT}
      className="h-control-touch md:h-control-sm"
    />
  );

  if (blocks.length === 0) {
    return (
      <EmptyState
        icon={<Blocks />}
        title={t("pages.editor.noBlocks")}
        text={t("pages.editor.noBlocksText")}
        action={add}
      />
    );
  }

  const draggedPlace = dragged && placeOf(blocks, dragged.id);
  return (
    <BlockRowsContext
      value={{
        blocks,
        // Forms close while dragging: the rows are the targets.
        open: dragged ? null : open,
        opened,
        onToggle: (id) => (open === id ? onOpen(null) : show(id)),
        dragged,
        gap,
        nameOf,
        onUpdate: (id, update) => {
          const place = placeOf(blocks, id);
          onBlocks(
            (current) => updateBlock(current, id, update),
            place ? pathOf(blocks, place) : "blocks",
          );
        },
        onAdd,
        onDuplicate,
        onRemove,
        onMove,
      }}
    >
      <div className="flex items-center justify-between gap-3">
        {/* "Go to field" for a problem with the list as a whole. */}
        <div id={fieldId("blocks")} tabIndex={-1} className="flex flex-col gap-1 outline-none">
          <p className="text-muted-foreground">{t("blocks.count", { count: blocks.length })}</p>
          <FieldError>{errors.blocks}</FieldError>
        </div>
        {add}
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={nearestGap(blocks)}
        // Closing the forms moves the rows while the drag has already begun.
        measuring={{
          droppable: { strategy: MeasuringStrategy.Always },
          dragOverlay: { measure: (node) => getClientRect(node, { ignoreTransform: true }) },
        }}
        onDragStart={onDragStart}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          screenReaderInstructions: { draggable: t("sortable.instructions") },
          announcements: SILENT,
        }}
      >
        <BlockRowList list={PAGE} blocks={blocks} />
        {createPortal(
          <DragOverlay dropAnimation={null} modifiers={[atPointer]}>
            {dragged && draggedPlace && (
              <DraggedRow block={dragged} path={pathOf(blocks, draggedPlace)} />
            )}
          </DragOverlay>,
          document.body,
        )}
      </DndContext>
      <p role="status" className="sr-only">
        {said}
      </p>
    </BlockRowsContext>
  );
}
