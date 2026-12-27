import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { Compartment, EditorState, Transaction } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { type Ref, useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/_shadcn/utils.ts";
import { continueMarkup, insertLink, toggleMark } from "./commands.ts";
import {
  addPlaceholder,
  dropLine,
  imagePlaceholders,
  removePlaceholder,
  resolvePlaceholder,
  showDropLine,
} from "./image-placeholders.ts";
import { markdownLanguage } from "./language.ts";
import { type ImageUpload, UploadPlaceholder } from "./upload-placeholder.tsx";

/** How an image gets to the server. Calls exactly one of `onReady` and `onFailed`, unless aborted. */
export type StartUpload = (
  file: File,
  callbacks: {
    signal: AbortSignal;
    onProgress: (progress: ImageUpload["progress"]) => void;
    onReady: (uploadId: string) => void;
    onFailed: (message: string) => void;
  },
) => void;

export type MarkdownEditorHandle = {
  focus: () => void;
  /** Uploads images to the cursor. */
  insertImages: (files: readonly File[]) => void;
};

const keys = keymap.of([
  { key: "Enter", run: continueMarkup },
  { key: "Mod-b", run: toggleMark("**") },
  { key: "Mod-i", run: toggleMark("*") },
  { key: "Mod-k", run: insertLink },
  // Tab is not bound: it leaves the field, as everywhere else in a form.
  ...defaultKeymap,
  ...historyKeymap,
]);

/** Colours and spacing from the design system; the type style comes from the wrapper's classes. */
const theme = EditorView.theme({
  "&": { color: "var(--foreground)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "inherit", lineHeight: "inherit", overflowX: "hidden" },
  ".cm-content": {
    padding: "0.5rem 0.625rem",
    minHeight: "10rem",
    caretColor: "var(--foreground)",
    fontWeight: "400",
  },
  ".cm-line": { padding: "0" },
  ".cm-dropLine": { position: "relative" },
  ".cm-dropLine::after": {
    content: '""',
    position: "absolute",
    insetInline: "0",
    borderTop: "2px solid var(--primary)",
  },
  ".cm-dropLine-above::after": { top: "-1px" },
  ".cm-dropLine-below::after": { bottom: "-1px" },
});

/**
 * Images among pasted or dropped data. A copy from a word processor has a picture of itself beside
 * its text and HTML, which is not what was meant; a file from the Finder may have its name as text.
 */
function imagesIn(data: DataTransfer | null): File[] {
  if (!data || (data.getData("text/plain") !== "" && data.getData("text/html") !== "")) return [];
  return [...data.files].filter((file) => file.type.startsWith("image/"));
}

/** The one change that makes `before` into `after`. */
function difference(before: string, after: string) {
  const shorter = Math.min(before.length, after.length);
  let start = 0;
  while (start < shorter && before[start] === after[start]) start++;
  let end = 0;
  while (end < shorter - start && before.at(-1 - end) === after.at(-1 - end)) end++;
  return {
    from: start,
    to: before.length - end,
    insert: after.slice(start, after.length - end),
  };
}

/**
 * A text editor for Markdown (design system: MarkdownField): CodeMirror with highlighting, lists
 * that continue, and images by drop and paste. What it shows is what is saved. Labels and errors
 * belong to the field around it. Each language gets an editor of its own, for its own undo.
 */
export function MarkdownEditor({
  id,
  value,
  onChange,
  upload,
  onImagesRefused,
  labelledBy,
  describedBy,
  invalid = false,
  lang,
  className,
  ref,
}: {
  /** The id of the text itself, to focus it. */
  id?: string;
  value: string;
  onChange: (text: string) => void;
  /** Without it the text takes no images: one pasted or dropped is refused. */
  upload?: StartUpload;
  onImagesRefused?: () => void;
  labelledBy: string;
  describedBy?: string;
  invalid?: boolean;
  lang?: string;
  className?: string;
  ref?: Ref<MarkdownEditorHandle>;
}) {
  const parent = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const attributes = useRef(new Compartment());
  const controllers = useRef(new Map<string, AbortController>());
  const [uploads, setUploads] = useState<readonly ImageUpload[]>([]);
  const [dragging, setDragging] = useState(false);
  // The editor lives longer than one render; its handlers read the latest props here.
  const latest = useRef({ value, onChange, upload, onImagesRefused });
  useEffect(() => {
    latest.current = { value, onChange, upload, onImagesRefused };
  });
  /** Texts given to `onChange` that have not come back as `value` yet, oldest first. */
  const reported = useRef<string[]>([]);

  function start(files: readonly File[], at: number) {
    const editor = view.current;
    if (!editor) return;
    const { upload: send } = latest.current;
    if (!send) return latest.current.onImagesRefused?.();
    for (const file of files) {
      const key = `${Date.now()}-${Math.random()}`;
      const host = document.createElement("div");
      const controller = new AbortController();
      controllers.current.set(key, controller);
      const change = (progress: ImageUpload["progress"]) =>
        setUploads((all) => all.map((each) => (each.key === key ? { ...each, progress } : each)));
      setUploads((all) => [...all, { key, file, host, progress: { step: "uploading", share: 0 } }]);
      addPlaceholder(editor, key, at, host);
      send(file, {
        signal: controller.signal,
        onProgress: change,
        onReady: (id) => {
          if (view.current) resolvePlaceholder(view.current, key, `![](upload:${id})`);
          forget(key);
        },
        onFailed: (message) => change({ step: "failed", message }),
      });
    }
  }

  function forget(key: string) {
    controllers.current.delete(key);
    setUploads((all) => all.filter((each) => each.key !== key));
  }

  function dismiss(key: string) {
    controllers.current.get(key)?.abort();
    if (view.current) {
      removePlaceholder(view.current, key);
      view.current.focus();
    }
    forget(key);
  }

  const startLatest = useRef(start);
  useEffect(() => {
    startLatest.current = start;
  });

  useEffect(() => {
    const running = controllers.current;
    const editor = new EditorView({
      parent: parent.current ?? undefined,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          history(),
          keys,
          markdownLanguage,
          theme,
          // The browser draws cursor and selection itself: iOS needs its own handles and magnifier.
          EditorView.lineWrapping,
          imagePlaceholders,
          dropLine,
          attributes.current.of([]),
          EditorView.updateListener.of((update) => {
            if (!update.docChanged) return;
            const text = update.state.doc.toString();
            reported.current.push(text);
            latest.current.onChange(text);
          }),
          EditorView.domEventHandlers({
            paste: (event, target) => {
              const images = imagesIn(event.clipboardData);
              if (images.length === 0) return false;
              event.preventDefault();
              startLatest.current(images, target.state.selection.main.head);
              return true;
            },
            dragover: (event, target) => {
              if (!latest.current.upload || !event.dataTransfer?.types.includes("Files")) return;
              const at = target.posAtCoords({ x: event.clientX, y: event.clientY });
              showDropLine(target, at ?? target.state.doc.length);
            },
            drop: (event, target) => {
              setDragging(false);
              showDropLine(target, null);
              const images = imagesIn(event.dataTransfer);
              if (images.length === 0) return false;
              event.preventDefault();
              const at = target.posAtCoords({ x: event.clientX, y: event.clientY });
              startLatest.current(images, at ?? target.state.doc.length);
              return true;
            },
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      for (const controller of running.values()) controller.abort();
      running.clear();
      editor.destroy();
      view.current = null;
      reported.current = [];
      setUploads([]);
    };
  }, []);

  // From outside, e.g. a restored version. What was typed here comes back as well, maybe after
  // the next change is already in: that must not replace the newer text.
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const own = reported.current.indexOf(value);
    if (own >= 0) {
      reported.current.splice(0, own + 1);
      return;
    }
    reported.current = [];
    const text = editor.state.doc.toString();
    if (text === value) return;
    editor.dispatch({
      // Only what differs, so the cursor stays, e.g. when the API trimmed the end.
      changes: difference(text, value),
      annotations: Transaction.addToHistory.of(false),
    });
    // Not typed here, so nothing to wait for.
    reported.current = [];
  }, [value]);

  useEffect(() => {
    view.current?.dispatch({
      effects: attributes.current.reconfigure(
        EditorView.contentAttributes.of({
          ...(id ? { id } : {}),
          "aria-labelledby": labelledBy,
          ...(describedBy ? { "aria-describedby": describedBy } : {}),
          ...(invalid ? { "aria-invalid": "true" } : {}),
          ...(lang ? { lang } : {}),
          // CodeMirror switches these off, for code. This is prose, often written on a phone.
          spellcheck: "true",
          autocorrect: "on",
          autocapitalize: "sentences",
          writingsuggestions: "true",
        }),
      ),
    });
  }, [id, labelledBy, describedBy, invalid, lang]);

  useImperativeHandle(ref, () => ({
    focus: () => view.current?.focus(),
    insertImages: (files) => {
      if (view.current) startLatest.current(files, view.current.state.selection.main.head);
    },
  }));

  return (
    <>
      <div
        ref={parent}
        data-invalid={invalid || undefined}
        data-dragging={dragging || undefined}
        onDragOver={(event) => {
          if (upload && event.dataTransfer.types.includes("Files")) setDragging(true);
        }}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
          setDragging(false);
          if (view.current) showDropLine(view.current, null);
        }}
        className={cn(
          "w-full min-w-0 border border-input bg-transparent transition-colors dark:bg-input/30",
          "type-input-mobile md:type-ui md:leading-normal",
          "focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/50",
          "data-invalid:border-destructive data-invalid:ring-1 data-invalid:ring-destructive/20",
          "data-dragging:border-dashed data-dragging:border-ring data-dragging:bg-muted",
          className,
        )}
      />
      {uploads.map((each) =>
        createPortal(
          <UploadPlaceholder upload={each} onDismiss={() => dismiss(each.key)} />,
          each.host,
          each.key,
        ),
      )}
    </>
  );
}
