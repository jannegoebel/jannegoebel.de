import { type ReactNode, useLayoutEffect, useRef } from "react";

/**
 * The fields of a form that closes once it is saved: `locked` while that runs, because what is
 * typed by then would be lost with it. After a failed save the focus is back where it was.
 */
export function FieldLock({
  locked,
  className,
  children,
}: {
  locked: boolean;
  className?: string;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const held = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    const active = document.activeElement;
    if (locked) {
      // `inert` takes the focus away, but only after this.
      held.current = active instanceof HTMLElement && box.current?.contains(active) ? active : null;
      return;
    }
    if (active === null || active === document.body) held.current?.focus({ preventScroll: true });
    held.current = null;
  }, [locked]);
  return (
    <div ref={box} inert={locked} className={className}>
      {children}
    </div>
  );
}
