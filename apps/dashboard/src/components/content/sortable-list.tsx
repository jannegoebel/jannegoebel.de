import type { ReactNode } from "react";
import { cn } from "@/lib/_shadcn/utils.ts";
import { SortableArea, type SortableItem } from "./sortable-area.tsx";
import { useSortableItem } from "./use-sortable-item.tsx";

/** A list of `SortableArea` items as `<ul>`; each row gets the grip to put at its start. */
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
  return (
    <SortableArea items={items} onMove={onMove} disabled={disabled}>
      <ul className={className}>
        {items.map((item) => (
          <Row key={item.id} item={item} disabled={disabled}>
            {(grip) => children(item, grip)}
          </Row>
        ))}
      </ul>
    </SortableArea>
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
  const { setNodeRef, style, isDragging, grip } = useSortableItem(item, disabled);
  return (
    <li ref={setNodeRef} style={style} className={cn("relative", isDragging && "z-10 shadow-menu")}>
      {children(grip)}
    </li>
  );
}
