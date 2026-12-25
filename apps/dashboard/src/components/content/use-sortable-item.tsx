import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/_shadcn/utils.ts";
import type { SortableItem } from "./sortable-area.tsx";

/** One item of a `SortableArea`: the ref and style for its row, and the grip to put in it. */
export function useSortableItem(item: SortableItem, disabled = false) {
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
  return {
    setNodeRef,
    style: { transform: CSS.Translate.toString(transform), transition },
    isDragging,
    grip,
  };
}
