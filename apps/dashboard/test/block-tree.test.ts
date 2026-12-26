import type { Block, InnerBlock } from "@jg/blocks/schema";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  accepts,
  blockAt,
  blocksIn,
  columnKey,
  insertBlock,
  landing,
  moveBlock,
  PAGE,
  pathOf,
  placeOf,
  removeBlock,
  updateBlock,
} from "../src/components/blocks/block-tree.ts";

const line = (id: string): InnerBlock => ({ id, type: "divider", kind: "line", size: "m" });
const columns = (id: string, ...lists: string[][]): Block => ({
  id,
  type: "columns",
  columns: lists.map((ids) => ids.map(line)),
});

/** a, then columns with b and c left and nothing right, then d. */
const PAGE_BLOCKS: Block[] = [line("a"), columns("x", ["b", "c"], []), line("d")];
const LEFT = columnKey("x", 0);
const RIGHT = columnKey("x", 1);

/** The blocks as ids: `["a", { x: [["b"], []] }]`. */
const shape = (blocks: Block[]) =>
  blocks.map((block) =>
    block.type === "columns"
      ? { [block.id]: block.columns.map((column) => column.map(({ id }) => id)) }
      : block.id,
  );

test("a block is found by its id and by a path", () => {
  assert.deepEqual(placeOf(PAGE_BLOCKS, "d"), { list: PAGE, index: 2 });
  assert.deepEqual(placeOf(PAGE_BLOCKS, "c"), { list: LEFT, index: 1 });
  assert.equal(placeOf(PAGE_BLOCKS, "gone"), null);
  assert.equal(pathOf(PAGE_BLOCKS, { list: PAGE, index: 2 }), "blocks.2");
  assert.equal(pathOf(PAGE_BLOCKS, { list: RIGHT, index: 0 }), "blocks.1.columns.1.0");
  assert.equal(blockAt(PAGE_BLOCKS, "blocks.0.text")?.id, "a");
  assert.equal(blockAt(PAGE_BLOCKS, "blocks.1.columns.0.1.source")?.id, "c");
  // The columns themselves, and a place that is empty by now.
  assert.equal(blockAt(PAGE_BLOCKS, "blocks.1.columns")?.id, "x");
  assert.equal(blockAt(PAGE_BLOCKS, "blocks.1.columns.1.0")?.id, "x");
  assert.equal(blockAt(PAGE_BLOCKS, "blocks.9"), null);
  assert.equal(blockAt(PAGE_BLOCKS, "meta.title"), null);
  assert.deepEqual(blocksIn(PAGE_BLOCKS, "gone:0"), []);
});

test("a move counts the gaps of the list as it is", () => {
  const move = (id: string, list: string, index: number) =>
    shape(moveBlock(PAGE_BLOCKS, id, { list, index }));
  const same = shape(PAGE_BLOCKS);
  // Before and after itself is where it is.
  assert.deepEqual(move("a", PAGE, 0), same);
  assert.deepEqual(move("a", PAGE, 1), same);
  assert.deepEqual(move("a", PAGE, 2), [{ x: [["b", "c"], []] }, "a", "d"]);
  assert.deepEqual(move("a", PAGE, 3), [{ x: [["b", "c"], []] }, "d", "a"]);
  assert.deepEqual(move("d", PAGE, 0), ["d", "a", { x: [["b", "c"], []] }]);
  assert.deepEqual(move("c", LEFT, 0), ["a", { x: [["c", "b"], []] }, "d"]);
  assert.deepEqual(landing(PAGE_BLOCKS, "a", { list: PAGE, index: 3 }), { list: PAGE, index: 2 });
  assert.deepEqual(landing(PAGE_BLOCKS, "a", { list: LEFT, index: 1 }), { list: LEFT, index: 1 });
});

test("a move into a column, between them and out", () => {
  const move = (id: string, list: string, index: number) =>
    shape(moveBlock(PAGE_BLOCKS, id, { list, index }));
  assert.deepEqual(move("a", LEFT, 1), [{ x: [["b", "a", "c"], []] }, "d"]);
  assert.deepEqual(move("d", RIGHT, 0), ["a", { x: [["b", "c"], ["d"]] }]);
  assert.deepEqual(move("b", RIGHT, 0), ["a", { x: [["c"], ["b"]] }, "d"]);
  assert.deepEqual(move("b", PAGE, 2), ["a", { x: [["c"], []] }, "b", "d"]);
  assert.equal(moveBlock(PAGE_BLOCKS, "gone", { list: PAGE, index: 0 }), PAGE_BLOCKS);
});

test("columns take no columns, and no list more than its limit", () => {
  const other = columns("y", [], []);
  assert.equal(accepts([...PAGE_BLOCKS, other], LEFT, other), false);
  const twoColumns = [...PAGE_BLOCKS, other];
  assert.equal(moveBlock(twoColumns, "y", { list: LEFT, index: 0 }), twoColumns);

  const ids = (count: number) => Array.from({ length: count }, (_, index) => `n${index}`);
  const full = [line("a"), columns("x", ids(20), ids(1))];
  assert.equal(accepts(full, LEFT, line("a")), false);
  assert.equal(moveBlock(full, "a", { list: LEFT, index: 0 }), full);
  // Within the full column it still moves.
  assert.equal(accepts(full, LEFT, line("n3")), true);
  const long = [...ids(99).map(line), columns("x", ["b"], [])];
  assert.equal(accepts(long, PAGE, line("b")), false);
});

test("a block that is there already is not inserted again", () => {
  assert.equal(insertBlock(PAGE_BLOCKS, { list: PAGE, index: 0 }, line("d")), PAGE_BLOCKS);
  assert.equal(insertBlock(PAGE_BLOCKS, { list: PAGE, index: 0 }, line("b")), PAGE_BLOCKS);
  // Nor columns with a block that stands elsewhere by now.
  const old = columns("y", ["a"], []);
  assert.equal(insertBlock(PAGE_BLOCKS, { list: PAGE, index: 0 }, old), PAGE_BLOCKS);
});

test("inserting, changing and removing reach into columns", () => {
  const filled = insertBlock(PAGE_BLOCKS, { list: RIGHT, index: 0 }, line("e"));
  assert.deepEqual(shape(filled), ["a", { x: [["b", "c"], ["e"]] }, "d"]);
  // Its column is gone: at the end of the page, so nothing is lost.
  assert.deepEqual(shape(insertBlock([line("a")], { list: RIGHT, index: 0 }, line("e"))), [
    "a",
    "e",
  ]);
  assert.deepEqual(shape(removeBlock(PAGE_BLOCKS, "b")), ["a", { x: [["c"], []] }, "d"]);
  assert.equal(removeBlock(PAGE_BLOCKS, "gone"), PAGE_BLOCKS);
  const grown = updateBlock(PAGE_BLOCKS, "c", (block) => ({ ...block, size: "l" }) as Block);
  assert.deepEqual(blocksIn(grown, LEFT)[1], { ...line("c"), size: "l" });
  assert.equal(
    updateBlock(PAGE_BLOCKS, "gone", (block) => block),
    PAGE_BLOCKS,
  );
});
