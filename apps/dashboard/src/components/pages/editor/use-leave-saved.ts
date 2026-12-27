import { useBlocker } from "@tanstack/react-router";
import { useRef } from "react";
import type { SaveStatus } from "@/lib/content/autosave.ts";

/** Leaving waits this long for the last save, then it asks. */
const LEAVE_TIMEOUT = 5_000;

/**
 * Leaving an editor saves first and asks only if that does not work (`blocker`); switching tabs is
 * no leaving. After `release` nothing asks any more, e.g. once the page is deleted.
 */
export function useLeaveSaved(autosave: {
  /** `null` if something could not be saved. */
  flush: () => Promise<unknown>;
  state: () => { status: SaveStatus; dirty: boolean };
}) {
  const gone = useRef(false);
  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (gone.current || current.pathname === next.pathname) return false;
      const saving = autosave.flush();
      const late = new Promise<null>((resolve) => setTimeout(resolve, LEAVE_TIMEOUT, null));
      if (await Promise.race([saving, late])) return false;
      // Signed out: the way to the sign-in is no question, the copy in this browser waits.
      const { status: now } = autosave.state();
      return !(now.kind === "failed" && now.code === "unauthorized");
    },
    // Closing the tab cannot wait: the browser asks, and meanwhile it is saved.
    enableBeforeUnload: () => {
      const { dirty: open } = autosave.state();
      if (!open || gone.current) return false;
      void autosave.flush();
      return true;
    },
    withResolver: true,
  });
  return {
    blocker,
    release: () => {
      gone.current = true;
    },
  };
}
