import type {
  ClientRect,
  CollisionDetection,
  KeyboardCoordinateGetter,
  Modifier,
} from "@dnd-kit/core";
import { getEventCoordinates } from "@dnd-kit/utilities";
import type { Block } from "@jg/blocks/schema";
import { accepts, blocksIn, type ListKey, PAGE, type Place, placeOf } from "./block-tree.ts";

// Where a dragged block would land. The rows stay where they are and a line shows the gap, so this
// is all about the pointer's height among them.

/** What a drop target is: a block's row, or a whole column, which may be empty. */
export type DropData =
  | { kind: "row"; list: ListKey; index: number }
  | { kind: "column"; list: ListKey };

const distance = (rect: ClientRect, y: number) =>
  y < rect.top ? rect.top - y : y > rect.bottom ? y - rect.bottom : 0;
const middle = (rect: ClientRect) => rect.top + rect.height / 2;

/**
 * The gap nearest to the pointer: in the column it is over, if that takes the block, else on the
 * page. The keyboard stays in the block's own list. The gap is in the collision's `data.place`.
 */
export const nearestGap =
  (blocks: Block[]): CollisionDetection =>
  ({ active, collisionRect, droppableContainers, droppableRects, pointerCoordinates }) => {
    const from = placeOf(blocks, String(active.id));
    if (!from) return [];
    const block = blocksIn(blocks, from.list)[from.index]!;
    const y = pointerCoordinates?.y ?? middle(collisionRect);
    const targets = droppableContainers.flatMap((container) => {
      const rect = droppableRects.get(container.id);
      return rect ? [{ container, rect, data: container.data.current as DropData }] : [];
    });

    const column = targets.find(
      ({ data, rect }) =>
        data.kind === "column" && distance(rect, y) === 0 && accepts(blocks, data.list, block),
    );
    const list = pointerCoordinates ? (column?.data.list ?? PAGE) : from.list;
    const [row] = targets
      .filter(({ data }) => data.kind === "row" && data.list === list)
      .toSorted((a, b) => distance(a.rect, y) - distance(b.rect, y));
    const hit = row ?? column;
    if (!hit) return [];
    const index = hit.data.kind === "row" ? hit.data.index + (y > middle(hit.rect) ? 1 : 0) : 0;
    const place: Place = { list, index };
    return [{ id: hit.container.id, data: { droppableContainer: hit.container, value: 0, place } }];
  };

export const placeIn = (collisions: { data?: Record<string, unknown> }[] | null): Place | null =>
  (collisions?.[0]?.data?.place as Place | undefined) ?? null;

/** Up and down move past the neighbours in the block's own list. */
export const pastNeighbours: KeyboardCoordinateGetter = (
  event,
  { context: { active, collisionRect, collisions, droppableContainers, droppableRects } },
) => {
  if (event.code !== "ArrowDown" && event.code !== "ArrowUp") return undefined;
  event.preventDefault();
  const from = active?.data.current as Place | undefined;
  if (!from || !collisionRect) return undefined;
  const gap = placeIn(collisions)?.index ?? from.index;
  const now = gap > from.index ? gap - 1 : gap;
  const next = now + (event.code === "ArrowDown" ? 1 : -1);
  const row = droppableContainers.getEnabled().find(({ data }) => {
    const target = data.current as DropData;
    return target.kind === "row" && target.list === from.list && target.index === next;
  });
  const rect = row && droppableRects.get(row.id);
  if (!rect) return undefined;
  // Just past its middle, on the far side of where the block came from.
  const y = middle(rect) + Math.sign(next - from.index);
  return { x: collisionRect.left, y: y - collisionRect.height / 2 };
};

/**
 * Keeps the dragged row at the pointer's height. dnd-kit measures the row when the open form has
 * already closed, so below that form it would be off by the form's height.
 */
export const atPointer: Modifier = ({ activatorEvent, overlayNodeRect, transform }) => {
  const start = activatorEvent && getEventCoordinates(activatorEvent);
  if (!start || !overlayNodeRect) return transform;
  return { ...transform, y: transform.y + start.y - middle(overlayNodeRect) };
};
