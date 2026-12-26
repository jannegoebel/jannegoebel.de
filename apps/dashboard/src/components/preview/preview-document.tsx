import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "@/lib/theme/use-theme.ts";
import previewCss from "@/preview.css?url";
import type { Language } from "@jg/content/plain";

/**
 * Only in the dev server: Vite swaps a changed stylesheet in the dashboard's own document, not in
 * a frame. Without this a renderer's new classes would have no style here until a reload.
 */
function followStylesheet(inside: Document): (() => void) | undefined {
  // Spelled out, because the build drops only `import.meta.hot` itself.
  if (!import.meta.hot) return;
  const hot = import.meta.hot;
  const onUpdate = ({ updates }: { updates: { path: string }[] }) => {
    if (!updates.some(({ path }) => path.split("?")[0] === previewCss.split("?")[0])) return;
    const [old, ...rest] = inside.querySelectorAll<HTMLLinkElement>('link[rel="stylesheet"]');
    for (const link of rest) link.remove();
    // The old one goes when the new one is there, so nothing shows unstyled.
    const next = inside.createElement("link");
    next.rel = "stylesheet";
    next.href = `${previewCss}?t=${Date.now()}`;
    next.addEventListener("load", () => old?.remove());
    inside.head.append(next);
  };
  hot.on("vite:afterUpdate", onUpdate);
  return () => hot.off("vite:afterUpdate", onUpdate);
}

/**
 * A document of its own for what the website will show: the website's stylesheet, none of the
 * dashboard's, and media queries that follow the iframe's width. React renders into it, so a
 * change shows without a reload. `srcDoc` instead of an empty iframe for its doctype: without one
 * the browser lays out in quirks mode, unlike the website.
 */
export function PreviewDocument({
  title,
  language,
  className,
  style,
  children,
}: {
  title: string;
  language: Language;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const { resolvedTheme } = useTheme();
  const frame = useRef<HTMLIFrameElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const root = body?.ownerDocument.documentElement;
    if (!root) return;
    root.lang = language;
    root.classList.toggle("dark", resolvedTheme === "dark");
  }, [body, language, resolvedTheme]);

  // A frame swallows the pointer: what is dragged over it from outside, a block or a selection,
  // would stop there. So it steps aside while a button is held.
  useEffect(() => {
    const aside = (value: string) => () =>
      frame.current?.style.setProperty("pointer-events", value);
    const [away, back] = [aside("none"), aside("auto")];
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("pointerup", back, true);
    window.addEventListener("pointercancel", back, true);
    return () => {
      window.removeEventListener("pointerdown", away, true);
      window.removeEventListener("pointerup", back, true);
      window.removeEventListener("pointercancel", back, true);
    };
  }, []);

  useEffect(() => (body ? followStylesheet(body.ownerDocument) : undefined), [body]);

  useEffect(() => {
    const inside = body?.ownerDocument;
    if (!inside) return;
    // Shortcuts such as Ctrl/Cmd + S belong to the dashboard, wherever the focus is.
    const onKey = (event: KeyboardEvent) => {
      if (!event.metaKey && !event.ctrlKey) return;
      if (!window.dispatchEvent(new KeyboardEvent("keydown", event))) event.preventDefault();
    };
    // A file dropped here would replace the page with itself.
    const refuse = (event: DragEvent) => event.preventDefault();
    inside.addEventListener("keydown", onKey);
    inside.addEventListener("dragover", refuse);
    inside.addEventListener("drop", refuse);
    return () => {
      inside.removeEventListener("keydown", onKey);
      inside.removeEventListener("dragover", refuse);
      inside.removeEventListener("drop", refuse);
    };
  }, [body]);

  return (
    <iframe
      ref={frame}
      title={title}
      className={className}
      style={style}
      srcDoc={`<!doctype html><link rel="stylesheet" href="${previewCss}">`}
      // Loaded with its stylesheet, so nothing shows unstyled.
      onLoad={(event) => setBody(event.currentTarget.contentDocument?.body ?? null)}
    >
      {body && createPortal(children, body)}
    </iframe>
  );
}
