import {
  type Block,
  COLUMN_BLOCK_LIMIT,
  type ColumnsBlock,
  type InnerBlock,
  PAGE_BLOCK_LIMIT,
} from "@jg/blocks/schema";

// A page's blocks as the lists they stand in: the page itself, and each column of a columns block.

/** `page`, or a column as `<id of its columns block>:<0, 1 or 2>`. */
export type ListKey = string;
export const PAGE: ListKey = "page";
export const columnKey = (columnsId: string, column: number): ListKey => `${columnsId}:${column}`;

/** A gap in a list: before the block at `index`, or at the end. */
export type Place = { list: ListKey; index: number };

const isColumns = (block: Block): block is ColumnsBlock => block.type === "columns";

/** All lists in the order of the page. */
function lists(blocks: Block[]): { key: ListKey; blocks: Block[] }[] {
  return [
    { key: PAGE, blocks },
    ...blocks
      .filter(isColumns)
      .flatMap(({ id, columns }) =>
        columns.map((column, index) => ({ key: columnKey(id, index), blocks: column })),
      ),
  ];
}

export const blocksIn = (blocks: Block[], list: ListKey): Block[] =>
  lists(blocks).find(({ key }) => key === list)?.blocks ?? [];

/** Where a block stands, or `null` when it is gone. */
export function placeOf(blocks: Block[], id: string): Place | null {
  for (const list of lists(blocks)) {
    const index = list.blocks.findIndex((block) => block.id === id);
    if (index >= 0) return { list: list.key, index };
  }
  return null;
}

/** The path of the block at a place, as in the API's problems: `blocks.3.columns.1.0`. */
export function pathOf(blocks: Block[], { list, index }: Place): string {
  if (list === PAGE) return `blocks.${index}`;
  const parent = blocks.findIndex(
    (block) =>
      isColumns(block) && block.columns.some((_, each) => columnKey(block.id, each) === list),
  );
  return `blocks.${parent}.columns.${list.split(":").at(-1)}.${index}`;
}

/** The innermost block a path leads into: `blocks.3.columns.1.0.source` is that column's first. */
export function blockAt(blocks: Block[], path: string): Block | null {
  const [root, index, inside, column, inner] = path.split(".");
  const block = root === "blocks" ? blocks[Number(index)] : undefined;
  if (!block) return null;
  if (!isColumns(block) || inside !== "columns") return block;
  return block.columns[Number(column)]?.[Number(inner)] ?? block;
}

/** Whether a list may take a block: no columns in columns, and never more than its limit. */
export function accepts(blocks: Block[], list: ListKey, block: Block): boolean {
  const there = blocksIn(blocks, list);
  // It moves within its list.
  if (there.some(({ id }) => id === block.id)) return true;
  if (list === PAGE) return there.length < PAGE_BLOCK_LIMIT;
  return !isColumns(block) && there.length < COLUMN_BLOCK_LIMIT;
}

function change(blocks: Block[], list: ListKey, update: (blocks: Block[]) => Block[]): Block[] {
  if (list === PAGE) return update(blocks);
  return blocks.map((block) =>
    isColumns(block)
      ? {
          ...block,
          columns: block.columns.map((column, index) =>
            columnKey(block.id, index) === list ? (update(column) as InnerBlock[]) : column,
          ),
        }
      : block,
  );
}

const idsIn = (blocks: Block[]): string[] =>
  lists(blocks).flatMap((list) => list.blocks.map(({ id }) => id));

/**
 * Inserts a block; at the end of the page when its column is gone meanwhile, so nothing is lost.
 * One that is there already, e.g. because the draft was replaced before an undo, stays as it is.
 */
export function insertBlock(blocks: Block[], { list, index }: Place, block: Block): Block[] {
  const there = new Set(idsIn(blocks));
  if (idsIn([block]).some((id) => there.has(id))) return blocks;
  if (!lists(blocks).some(({ key }) => key === list)) return [...blocks, block];
  return change(blocks, list, (current) => current.toSpliced(index, 0, block));
}

export function removeBlock(blocks: Block[], id: string): Block[] {
  const place = placeOf(blocks, id);
  if (!place) return blocks;
  return change(blocks, place.list, (current) => current.filter((block) => block.id !== id));
}

export function updateBlock(blocks: Block[], id: string, update: (block: Block) => Block): Block[] {
  const place = placeOf(blocks, id);
  if (!place) return blocks;
  return change(blocks, place.list, (current) =>
    current.map((block) => (block.id === id ? update(block) : block)),
  );
}

/** Where a block ends up when it moves to a gap; the gap before and after itself are its place. */
export function landing(blocks: Block[], id: string, to: Place): Place {
  const from = placeOf(blocks, id);
  const shifts = from?.list === to.list && from.index < to.index;
  return shifts ? { ...to, index: to.index - 1 } : to;
}

/** Moves a block to a gap of any list; the same blocks if it stays or may not go there. */
export function moveBlock(blocks: Block[], id: string, to: Place): Block[] {
  const from = placeOf(blocks, id);
  if (!from) return blocks;
  const block = blocksIn(blocks, from.list)[from.index]!;
  const target = landing(blocks, id, to);
  if (target.list === from.list && target.index === from.index) return blocks;
  if (!accepts(blocks, to.list, block)) return blocks;
  return insertBlock(removeBlock(blocks, id), target, block);
}
