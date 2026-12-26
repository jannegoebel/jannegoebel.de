import { useSyncExternalStore } from "react";

/** From `--breakpoint-md` in index.css on: the sidebar shows, and the editor has two columns. */
const WIDE = "(min-width: 1150px)";

function subscribe(onChange: () => void) {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** Whether the window is `md` or wider, for what CSS alone cannot decide. */
export const useWide = () => useSyncExternalStore(subscribe, () => window.matchMedia(WIDE).matches);
