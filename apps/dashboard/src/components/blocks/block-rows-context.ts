import type { Block } from "@jg/blocks/schema";
import { createContext, useContext } from "react";
import type { ListKey, Place } from "./block-tree.ts";

/** What the rows share: the blocks, which one is open, where a dragged one lands, the actions. */
export type BlockRows = {
  blocks: Block[];
  open: string | null;
  /** Opened at least once. Their forms stay, hidden, with their undo and their uploads. */
  opened: ReadonlySet<string>;
  onToggle: (id: string) => void;
  dragged: Block | null;
  /** The gap the line shows, or `null` where nothing would move. */
  gap: Place | null;
  nameOf: (block: Block, place: Place) => string;
  onUpdate: (id: string, update: (block: Block) => Block) => void;
  onAdd: (list: ListKey, block: Block) => void;
  onDuplicate: (block: Block, place: Place) => void;
  onRemove: (block: Block, place: Place) => void;
  onMove: (block: Block, to: Place) => void;
};

export const BlockRowsContext = createContext<BlockRows | null>(null);

export function useBlockRows(): BlockRows {
  const rows = useContext(BlockRowsContext);
  if (!rows) throw new Error("Block rows need a BlockRowsContext");
  return rows;
}
