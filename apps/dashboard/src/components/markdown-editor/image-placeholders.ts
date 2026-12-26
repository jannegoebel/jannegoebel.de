import { isolateHistory } from "@codemirror/commands";
import { type EditorState, StateEffect, StateField } from "@codemirror/state";
import { Decoration, EditorView, WidgetType } from "@codemirror/view";

// While an image uploads, a placeholder stands where it will be. It is a decoration, not text:
// nothing of it is saved, and it moves along while the user keeps typing.

type Placeholder = {
  key: string;
  /** Start of the line it belongs to. */
  line: number;
  /** Above its line (it was empty: whoever goes on typing there writes below the image), or below. */
  above: boolean;
  host: HTMLElement;
};

const add = StateEffect.define<Placeholder>({
  map: (value, changes) => ({ ...value, line: changes.mapPos(value.line, value.above ? -1 : 1) }),
});
const remove = StateEffect.define<string>();
/** The placeholder belongs to another line, in the text as it is after the change. */
const move = StateEffect.define<{ key: string; line: number }>();

class HostWidget extends WidgetType {
  readonly key: string;
  readonly host: HTMLElement;

  constructor({ key, host }: Placeholder) {
    super();
    this.key = key;
    this.host = host;
  }
  override eq(other: HostWidget) {
    return other.key === this.key;
  }
  // The same element every time, so React's content in it survives when the line is redrawn.
  toDOM() {
    return this.host;
  }
  override ignoreEvent() {
    return true;
  }
}

export const imagePlaceholders = StateField.define<readonly Placeholder[]>({
  create: () => [],
  update(current, transaction) {
    let next = current;
    if (transaction.docChanged && next.length > 0) {
      next = next.map((each) => ({
        ...each,
        line: transaction.newDoc.lineAt(transaction.changes.mapPos(each.line, each.above ? -1 : 1))
          .from,
      }));
    }
    for (const effect of transaction.effects) {
      if (effect.is(add)) next = [...next, effect.value];
      if (effect.is(remove)) next = next.filter((each) => each.key !== effect.value);
      if (effect.is(move)) {
        const { key, line } = effect.value;
        next = next.map((each) => (each.key === key ? { ...each, line } : each));
      }
    }
    return next;
  },
  provide: (field) =>
    EditorView.decorations.compute([field, "doc"], (state) =>
      Decoration.set(
        // By line, so one below a line comes before one above the next: both stand at the same place.
        state
          .field(field)
          .toSorted((a, b) => a.line - b.line)
          .map((each) => {
            const { at, side } = shownAt(state, each);
            return Decoration.widget({ widget: new HostWidget(each), block: true, side }).range(at);
          }),
        true,
      ),
    ),
});

/** Where the image goes into the text. */
const insertsAt = (state: EditorState, { line, above }: Placeholder) =>
  above ? line : state.doc.lineAt(line).to;

/**
 * Where the placeholder is drawn. Below a line means before the next one, not after its end: since
 * 6.44, @codemirror/view loses the line break after a character typed in front of a block widget at
 * the end of a line. Only the last line has no next one; there is no break to lose.
 */
function shownAt(state: EditorState, { line, above }: Placeholder) {
  if (above) return { at: line, side: -1 };
  const { to } = state.doc.lineAt(line);
  return to < state.doc.length ? { at: to + 1, side: -1 } : { at: to, side: 1 };
}

/** Shows `host` where an image dropped or pasted at `at` will be. */
export function addPlaceholder(view: EditorView, key: string, at: number, host: HTMLElement) {
  const line = view.state.doc.lineAt(Math.min(at, view.state.doc.length));
  const above = line.text.trim() === "";
  view.dispatch({ effects: add.of({ key, line: line.from, above, host }) });
}

export function removePlaceholder(view: EditorView, key: string) {
  view.dispatch({ effects: remove.of(key) });
}

/**
 * Replaces the placeholder with `snippet` as a paragraph of its own; undo takes it out alone. The
 * ones after it at the same place stay after it, whichever upload is done first.
 */
export function resolvePlaceholder(view: EditorView, key: string, snippet: string) {
  const { state } = view;
  const all = state.field(imagePlaceholders);
  const index = all.findIndex((each) => each.key === key);
  const placeholder = all[index];
  if (!placeholder) return;
  const from = insertsAt(state, placeholder);
  const before = state.sliceDoc(Math.max(0, from - 2), from);
  const after = state.sliceDoc(from, from + 2);

  let insert: string;
  /** The line the next one at this place belongs to: the empty one again, or the snippet's. */
  let next: number;
  if (placeholder.above) {
    const lead = before === "" || before === "\n" || before === "\n\n" ? "" : "\n";
    insert = `${lead}${snippet}\n\n`;
    next = from + insert.length;
  } else {
    const trail = after === "" || after === "\n" || after === "\n\n" ? "" : "\n";
    insert = `\n\n${snippet}${trail}`;
    next = from + 2;
  }
  const following = all
    .slice(index + 1)
    .filter((each) => each.line === placeholder.line && each.above === placeholder.above);
  const changes = state.changes({ from, insert });
  view.dispatch({
    changes,
    // Whoever types on the line stays on their side of the image.
    selection: state.selection.map(changes, placeholder.above ? 1 : -1),
    effects: [remove.of(key), ...following.map((each) => move.of({ key: each.key, line: next }))],
    annotations: isolateHistory.of("full"),
    userEvent: "input.image",
  });
}

const setDropLine = StateEffect.define<number | null>();

/** The line an image dropped now goes to: below it, or above it when it is empty. */
export const dropLine = StateField.define<number | null>({
  create: () => null,
  update(current, transaction) {
    for (const effect of transaction.effects) if (effect.is(setDropLine)) return effect.value;
    return current === null ? null : transaction.changes.mapPos(current);
  },
  provide: (field) =>
    EditorView.decorations.compute([field, "doc"], (state) => {
      const at = state.field(field);
      if (at === null) return Decoration.none;
      const line = state.doc.lineAt(at);
      const side = line.text.trim() === "" ? "above" : "below";
      return Decoration.set(
        Decoration.line({ class: `cm-dropLine cm-dropLine-${side}` }).range(line.from),
      );
    }),
});

/** Shows where an image dropped at `at` will be; `null` hides it. */
export function showDropLine(view: EditorView, at: number | null) {
  const line = at === null ? null : view.state.doc.lineAt(at).from;
  if (view.state.field(dropLine) !== line) view.dispatch({ effects: setDropLine.of(line) });
}
