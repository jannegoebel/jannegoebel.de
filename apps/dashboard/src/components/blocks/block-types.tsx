import type { Block, BlockType, InnerBlock } from "@jg/blocks/schema";
import type { Language } from "@jg/content/plain";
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

/** A line about what a block holds, for the list of a column; empty when it holds nothing yet. */
export function blockSummary(block: InnerBlock, language: Language): string {
  switch (block.type) {
    case "markdown":
      return block.source[language]
        .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
        .replace(/[#>*_`-]/g, "")
        .trim();
    case "heading":
      return block.text[language];
    case "image":
      return block.alt[language];
    case "gallery":
      return block.items.length > 0 ? String(block.items.length) : "";
    case "table":
      return (
        block.rows[0]
          ?.map((cell) => cell[language])
          .filter(Boolean)
          .join(" · ") ?? ""
      );
    case "link-button":
      return block.label[language];
    case "property":
      return "";
    case "divider":
      return "";
  }
}

/** Icon buttons in a card's head: touch size below md. */
export const ICON_ACTION = "size-control-touch md:size-control-sm";

/** Moves an item of a list by one; the same list if it is at the edge. */
export function moved<T>(items: T[], index: number, by: -1 | 1): T[] {
  const to = index + by;
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[index], next[to]] = [next[to]!, next[index]!];
  return next;
}
