import { type ChangeSpec, EditorSelection, type StateCommand } from "@codemirror/state";

/** Wraps the selection in `mark`, or unwraps it when it already is, e.g. `**` for bold. */
export const toggleMark =
  (mark: string): StateCommand =>
  ({ state, dispatch }) => {
    const size = mark.length;
    const change = state.changeByRange((range) => {
      const outside =
        state.sliceDoc(range.from - size, range.from) === mark &&
        state.sliceDoc(range.to, range.to + size) === mark &&
        // `*` inside `**bold**` is not italic.
        (size > 1 || state.sliceDoc(range.from - 2, range.from) !== mark + mark);
      if (outside) {
        return {
          changes: [
            { from: range.from - size, to: range.from },
            { from: range.to, to: range.to + size },
          ],
          range: EditorSelection.range(range.anchor - size, range.head - size),
        };
      }
      return {
        changes: [
          { from: range.from, insert: mark },
          { from: range.to, insert: mark },
        ],
        range: EditorSelection.range(range.anchor + size, range.head + size),
      };
    });
    dispatch(state.update(change, { userEvent: "input", scrollIntoView: true }));
    return true;
  };

/** Makes the selection the text of a link and puts the cursor where its address goes. */
export const insertLink: StateCommand = ({ state, dispatch }) => {
  const change = state.changeByRange((range) => {
    const text = state.sliceDoc(range.from, range.to);
    // Without a text the cursor goes there first.
    const cursor = range.from + (text ? text.length + 3 : 1);
    return {
      changes: { from: range.from, to: range.to, insert: `[${text}]()` },
      range: EditorSelection.cursor(cursor),
    };
  });
  dispatch(state.update(change, { userEvent: "input", scrollIntoView: true }));
  return true;
};

/** Indent, then the marker of a list item (with a task's box) or a quote. */
const MARKER = /^(\s*)(?:([-*+])|(\d{1,9})([.)])|(>))(\s+)(\[[ xX]\]\s+)?/;

/** Enter in a list or quote starts the next item; on an empty item it ends the list. */
export const continueMarkup: StateCommand = ({ state, dispatch }) => {
  const { main } = state.selection;
  const line = state.doc.lineAt(main.head);
  const match = MARKER.exec(line.text);
  if (!match || !main.empty || main.head < line.from + match[0].length) return false;
  const [marker, indent, bullet, number, delimiter, quote, space, task] = match;

  if (line.text.trim() === marker.trim()) {
    dispatch(
      state.update({ changes: { from: line.from, to: line.to }, userEvent: "delete.dedent" }),
    );
    return true;
  }
  const next = bullet ?? quote ?? `${Number(number) + 1}${delimiter}`;
  const insert = `${state.lineBreak}${indent}${next}${space}${task ? "[ ] " : ""}`;
  const changes: ChangeSpec = { from: main.head, insert };
  dispatch(
    state.update({
      changes,
      selection: EditorSelection.cursor(main.head + insert.length),
      scrollIntoView: true,
      userEvent: "input",
    }),
  );
  return true;
};
