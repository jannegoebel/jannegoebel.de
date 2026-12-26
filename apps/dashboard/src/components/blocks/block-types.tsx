import type { Block, BlockType } from "@jg/blocks/schema";
import {
  Columns2,
  FileText,
  Heading,
  ImageIcon,
  Images,
  Link,
  type LucideIcon,
  SeparatorHorizontal,
  Table2,
  Tag,
} from "lucide-react";

/** The icons of the registry (`BLOCK_TYPES[type].icon`), as components. */
export const BLOCK_ICONS: Record<BlockType, LucideIcon> = {
  markdown: FileText,
  heading: Heading,
  image: ImageIcon,
  gallery: Images,
  table: Table2,
  "link-button": Link,
  property: Tag,
  columns: Columns2,
  divider: SeparatorHorizontal,
};

/** A new id for a block, as the API makes them: 12 characters of base64url. */
export function newBlockId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(9));
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_");
}

/** A copy with new ids, those of the blocks in its columns too. */
export function copyBlock<T extends Block>(block: T): T {
  const copy = structuredClone(block);
  copy.id = newBlockId();
  if (copy.type === "columns") {
    for (const column of copy.columns) for (const inner of column) inner.id = newBlockId();
  }
  return copy;
}
