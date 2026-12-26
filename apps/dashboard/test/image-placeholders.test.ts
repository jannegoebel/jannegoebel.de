/// <reference lib="dom" />
import { EditorState, type TransactionSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addPlaceholder,
  imagePlaceholders,
  removePlaceholder,
  resolvePlaceholder,
} from "../src/components/markdown-editor/image-placeholders.ts";

/** As much of an editor as the placeholders need, without a document. */
function editor(doc: string) {
  let state = EditorState.create({ doc, extensions: [imagePlaceholders] });
  const view = {
    get state() {
      return state;
    },
    dispatch: (spec: TransactionSpec) => {
      state = state.update(spec).state;
    },
  } as unknown as EditorView;
  return {
    view,
    text: () => state.doc.toString(),
    add: (at: number, ...keys: string[]) => {
      for (const key of keys) addPlaceholder(view, key, at, {} as HTMLElement);
    },
    done: (...keys: string[]) => {
      for (const key of keys) resolvePlaceholder(view, key, `![](${key})`);
    },
  };
}

const ORDERS = [
  ["a", "b", "c"],
  ["a", "c", "b"],
  ["b", "a", "c"],
  ["b", "c", "a"],
  ["c", "a", "b"],
  ["c", "b", "a"],
];

test("images dropped together keep their order, whichever is done first", () => {
  for (const order of ORDERS) {
    const below = editor("Davor\nDanach");
    below.add(0, "a", "b", "c");
    below.done(...order);
    assert.equal(below.text(), "Davor\n\n![](a)\n\n![](b)\n\n![](c)\n\nDanach", order.join());
    const empty = editor("");
    empty.add(0, "a", "b", "c");
    empty.done(...order);
    assert.equal(empty.text(), "![](a)\n\n![](b)\n\n![](c)\n\n", order.join());
  }
});

test("typing, a cancelled image and one at another line do not mix them up", () => {
  const { view, text, add, done } = editor("Eins\nZwei");
  add(0, "a", "b", "c");
  add(5, "d");
  done("a");
  // An alt text for the first, and more on the line above it.
  view.dispatch({ changes: { from: text().indexOf("![](a)") + 2, insert: "Alt" } });
  view.dispatch({ changes: { from: 4, insert: "!" } });
  removePlaceholder(view, "b");
  done("d", "c");
  assert.equal(text(), "Eins!\n\n![Alt](a)\n\n![](c)\n\nZwei\n\n![](d)");
});
