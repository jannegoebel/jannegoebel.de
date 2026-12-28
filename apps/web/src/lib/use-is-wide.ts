import { useSyncExternalStore } from "react";

/** The breakpoint `lg`. */
const WIDE = "(min-width: 1024px)";

const watchWide = (onChange: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** Whether the window is at least `lg` wide, for what CSS alone cannot decide; on the server it is. */
export function useIsWide(): boolean {
  return useSyncExternalStore(
    watchWide,
    () => matchMedia(WIDE).matches,
    () => true,
  );
}
