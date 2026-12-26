import { setUpCarousels } from "@jg/blocks/carousel";
import { type MouseEvent, type ReactNode, useEffect, useRef } from "react";

/** Where a block starts on the page: its wrapper has no box of its own (`display: contents`). */
const boxOf = (main: HTMLElement, id: string) =>
  main.querySelector(`[data-block="${CSS.escape(id)}"]`)?.firstElementChild ?? null;

/**
 * What stands inside the frame, with the padding of the website's `main`. Carousels turn as on
 * the website; links and the lightbox do nothing here, a click anywhere else on a block chooses it. The chosen block is outlined and comes
 * into view, once per `view` (device and language) and as soon as it has something to show.
 */
export function PreviewContent({
  selected,
  view,
  scale,
  onSelect,
  children,
}: {
  selected: string | null;
  view: string;
  scale: number;
  onSelect: (id: string) => void;
  children: ReactNode;
}) {
  const main = useRef<HTMLElement>(null);
  // What was scrolled to, or clicked, so typing does not move the page again.
  const shown = useRef<string | null>(null);
  const carousels = useRef<ReturnType<typeof setUpCarousels>>(null);

  useEffect(() => {
    const own = setUpCarousels(main.current!);
    carousels.current = own;
    return own.stop;
  }, []);
  // The images may have changed, or their size with the device.
  useEffect(() => carousels.current?.update());

  useEffect(() => {
    if (selected === null) {
      shown.current = null;
      return;
    }
    const target = `${view} ${selected}`;
    const box = main.current && boxOf(main.current, selected);
    if (!box || shown.current === target) return;
    shown.current = target;
    const frame = box.ownerDocument.defaultView!;
    const { top, bottom, height } = box.getBoundingClientRect();
    if (top >= 0 && bottom <= frame.innerHeight) return;
    // In the middle, or from its start when it is higher than the screen. Not `scrollIntoView`:
    // that would scroll the dashboard around the frame, too.
    const above = Math.max(32, (frame.innerHeight - height) / 2);
    frame.scrollTo({ top: frame.scrollY + top - above, behavior: "instant" });
  });

  const onClick = (event: MouseEvent<HTMLElement>) => {
    event.preventDefault();
    const element = event.target as Element;
    if (element.closest("[data-carousel-turn]")) return;
    // Selecting text to copy it ends with a click, too.
    if (element.ownerDocument.getSelection()?.isCollapsed === false) return;
    const id = element.closest("[data-block]")?.getAttribute("data-block");
    if (!id) return;
    shown.current = `${view} ${id}`;
    onSelect(id);
  };

  return (
    <main
      ref={main}
      className="overflow-x-hidden p-4 md:p-8"
      onClick={onClick}
      // The middle button opens links as well.
      onAuxClick={(event) => event.preventDefault()}
    >
      {selected !== null && (
        <style>
          {`[data-block="${CSS.escape(selected)}"] > * {
            outline: ${2 / scale}px solid var(--accent-ink);
            outline-offset: 0.4em;
          }`}
        </style>
      )}
      {children}
    </main>
  );
}
