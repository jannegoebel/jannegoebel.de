import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";

export type SortableItem = { id: string; name: string };

/**
 * Items that move by their grip: with the mouse or a finger, or with the keyboard (space picks
 * up, arrows move, space drops, escape cancels), announced for screen readers. Each move is
 * reported once, when dropped. The rows use `useSortableItem`.
 */
export function SortableArea({
  items,
  onMove,
  disabled = false,
  children,
}: {
  items: SortableItem[];
  onMove: (from: number, to: number) => void;
  disabled?: boolean;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  const sensors = useSensors(
    // A few pixels first, so a tap on the grip is not a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const nameOf = (id: string | number) => items.find((item) => item.id === id)?.name ?? "";
  const positionOf = (id: string | number) => items.findIndex((item) => item.id === id) + 1;

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    onMove(positionOf(active.id) - 1, positionOf(over.id) - 1);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        screenReaderInstructions: { draggable: t("sortable.instructions") },
        announcements: {
          onDragStart: ({ active }) => t("sortable.picked", { name: nameOf(active.id) }),
          onDragOver: ({ active, over }) =>
            over
              ? t("sortable.over", {
                  name: nameOf(active.id),
                  position: positionOf(over.id),
                  count: items.length,
                })
              : undefined,
          onDragEnd: ({ active, over }) =>
            t("sortable.dropped", {
              name: nameOf(active.id),
              position: positionOf(over?.id ?? active.id),
              count: items.length,
            }),
          onDragCancel: ({ active }) => t("sortable.cancelled", { name: nameOf(active.id) }),
        },
      }}
    >
      <SortableContext items={items} strategy={verticalListSortingStrategy} disabled={disabled}>
        {children}
      </SortableContext>
    </DndContext>
  );
}
