import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { sameContent } from "@/lib/content/page-draft.ts";

/**
 * A form that saves only when asked to, because what is saved counts at once: whether `value`
 * differs from what is stored, and a question before leaving with such changes (`LeaveDialog`),
 * also when the tab closes. `send` tells whether it was saved. While `busy`, e.g. with an upload
 * that `value` does not have yet, leaving asks as well.
 */
export function useManualSave<T>(
  value: T,
  send: (value: T) => Promise<boolean>,
  { busy = false }: { busy?: boolean } = {},
) {
  // As it was sent, not as it came back: the API trims, the fields keep what was typed.
  const [stored, setStored] = useState(value);
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const dirty = !sameContent(value, stored);

  // What leaving looks at, also when it had to wait for a save that was on its way.
  const latest = useRef({ value, stored, busy });
  useEffect(() => {
    latest.current.value = value;
    latest.current.busy = busy;
  }, [value, busy]);
  const running = useRef<Promise<void> | null>(null);
  const released = useRef(false);
  const blocker = useBlocker({
    shouldBlockFn: async ({ current, next }) => {
      if (released.current || current.pathname === next.pathname) return false;
      await running.current;
      if (released.current) return false;
      const { value, stored, busy } = latest.current;
      return busy || !sameContent(value, stored);
    },
    enableBeforeUnload: () => (dirty || busy) && !released.current,
    withResolver: true,
  });

  async function run(sent: T) {
    setState("saving");
    const done = await send(sent);
    if (done) {
      latest.current.stored = sent;
      setStored(sent);
    }
    setState(done ? "saved" : "idle");
    running.current = null;
  }

  return {
    dirty,
    saving: state === "saving",
    saved: state === "saved",
    /** Sends `sent`, unless a save is on its way. */
    save: (sent: T = value) => {
      if (!running.current) running.current = run(sent);
    },
    /** From here on leaving no longer asks, e.g. once what was edited is deleted. */
    release: () => {
      released.current = true;
    },
    blocker,
  };
}

/** Ctrl/Cmd + S saves, as in every editor. */
export function useSaveShortcut(save: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") {
        event.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
}
