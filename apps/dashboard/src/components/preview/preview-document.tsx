import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useTheme } from "@/lib/theme/use-theme.ts";
import previewCss from "@/preview.css?url";
import type { Language } from "@jg/content/plain";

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
  children,
}: {
  title: string;
  language: Language;
  className?: string;
  children: ReactNode;
}) {
  const { resolvedTheme } = useTheme();
  const [body, setBody] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const root = body?.ownerDocument.documentElement;
    if (!root) return;
    root.lang = language;
    root.classList.toggle("dark", resolvedTheme === "dark");
  }, [body, language, resolvedTheme]);

  return (
    <iframe
      title={title}
      className={className}
      srcDoc={`<!doctype html><link rel="stylesheet" href="${previewCss}">`}
      // Loaded with its stylesheet, so nothing shows unstyled.
      onLoad={(event) => setBody(event.currentTarget.contentDocument?.body ?? null)}
    >
      {body && createPortal(children, body)}
    </iframe>
  );
}
