import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { type AutosaveHandlers, createAutosave } from "./autosave.ts";
import { sameContent } from "./page-draft.ts";

/** A request without an answer for this long counts as failed, so the next can go. */
export const SAVE_TIMEOUT = 30_000;

/**
 * `createAutosave` in an editor: every change of `draft` goes in, what the API answered comes out.
 * It also saves when the tab goes to the background, which on the phone may be the last anyone
 * hears of it, and as soon as the network is back.
 */
export function useDraftAutosave<Content, Saved extends { revision: number; draft: Content }>(
  /** As the API had it when the editor opened. */
  opened: Saved,
  draft: Content,
  handlers: AutosaveHandlers<Content, Saved>,
) {
  const [autosave] = useState(() =>
    createAutosave<Content, Saved>({
      ...handlers,
      saved: opened,
      content: draft,
      same: sameContent,
    }),
  );
  useLayoutEffect(() => autosave.use(handlers));
  const state = useSyncExternalStore(autosave.subscribe, autosave.state);

  useEffect(() => {
    autosave.start();
    return () => autosave.stop();
  }, [autosave]);
  useEffect(() => autosave.change(draft), [autosave, draft]);

  useEffect(() => {
    // Closing or reloading the tab cannot wait for an answer: the copy in this browser is for that.
    let closing = false;
    const onPageHide = () => (closing = true);
    const onPageShow = () => (closing = false);
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && !closing) void autosave.flush();
    };
    const onOnline = () => autosave.retry();
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [autosave]);

  return { ...state, autosave };
}
