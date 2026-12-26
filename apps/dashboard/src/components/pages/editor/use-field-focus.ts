import { useEffect, useState } from "react";
import { fieldId } from "./fields.ts";

/**
 * "Go to field": once the tab shows it (and a form opened what hid it), the field gets the focus;
 * a field that never shows, e.g. a list, leaves it to the nearest thing around it.
 */
export function useFieldFocus(tab: string) {
  const [target, setTarget] = useState<string | null>(null);
  // What it leads to, so forms open what hides it.
  const [reveal, setReveal] = useState<{ path: string } | null>(null);

  useEffect(() => {
    if (!target) return;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      const segments = target.split(".");
      let element = document.getElementById(fieldId(target));
      // Not there yet, or on a tab that is about to show; an editor may still load its code.
      const loading = document.querySelector('[data-slot="field-loading"]') !== null;
      if (!element?.checkVisibility() && (loading || tries++ < 10)) {
        frame = requestAnimationFrame(attempt);
        return;
      }
      while (!element && segments.length > 1) {
        segments.pop();
        element = document.getElementById(fieldId(segments.join(".")));
      }
      // A form that is higher than its pane starts at the top.
      const tall = (element?.offsetHeight ?? 0) > window.innerHeight / 2;
      element?.scrollIntoView({ block: tall ? "start" : "center" });
      element?.focus({ preventScroll: true });
      setTarget(null);
    };
    frame = requestAnimationFrame(attempt);
    return () => cancelAnimationFrame(frame);
  }, [target, tab]);

  /** By path, without its language; `open` also opens what hides it. */
  const focusField = (path: string, open = true) => {
    if (open) setReveal({ path });
    setTarget(path);
  };
  /** Forgets where it led to, before the forms begin anew: they would open it again. */
  const forgetFocus = () => {
    setReveal(null);
    setTarget(null);
  };
  return { reveal, focusField, forgetFocus };
}
