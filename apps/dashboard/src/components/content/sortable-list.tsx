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
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/_shadcn/utils.ts";

export type SortableItem = { id: string; name: string };

/**
 * A list whose items move by their grip: with the mouse or a finger, or with the keyboard (space
 * picks up, arrows move, space drops, escape cancels). Each move is reported once, when dropped.
 */
export function SortableList<Item extends SortableItem>({
  items,
  onMove,
  children,
  className,
  disabled = false,
}: {
  items: Item[];
  onMove: (from: number, to: number) => void;
  /** One row; `grip` is the handle to put at its start. */
  children: (item: Item, grip: ReactNode) => ReactNode;
  className?: string;
  disabled?: boolean;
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
        <ul className={className}>
          {items.map((item) => (
            <Row key={item.id} item={item} disabled={disabled}>
              {(grip) => children(item, grip)}
            </Row>
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  );
}

function Row({
  item,
  disabled,
  children,
}: {
  item: SortableItem;
  disabled: boolean;
  children: (grip: ReactNode) => ReactNode;
}) {
  const { t } = useTranslation();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled });
  const grip = (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...listeners}
      aria-label={t("sortable.move", { name: item.name })}
      className={cn(
        "grid size-control-touch shrink-0 cursor-grab touch-none place-items-center text-muted-foreground outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring/50 md:size-control-sm [&_svg]:size-4",
        disabled && "cursor-default opacity-50",
      )}
    >
      <GripVertical aria-hidden />
    </button>
  );
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("relative", isDragging && "z-10 shadow-menu")}
    >
      {children(grip)}
    </li>
  );
}
