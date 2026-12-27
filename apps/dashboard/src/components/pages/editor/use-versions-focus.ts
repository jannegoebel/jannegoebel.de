import { useEffect, useRef } from "react";
import type { OpenVersions } from "./layout.ts";

/**
 * Opening, choosing and closing versions takes away what was pressed with its pane; the focus goes
 * on where the next one begins: their title, or the button or menu that opens them.
 */
export function useVersionsFocus(versions: OpenVersions, wide: boolean) {
  const title = useRef<HTMLHeadingElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const shown = useRef(versions);
  useEffect(() => {
    const before = shown.current;
    shown.current = versions;
    if (before?.id === versions?.id && !before === !versions) return;
    if (document.activeElement && document.activeElement !== document.body) return;
    const target = versions ? title : wide ? button : menu;
    target.current?.focus();
  }, [versions, wide]);
  return { title, button, menu };
}
