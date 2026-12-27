import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Globe, type GlobeState } from "../components/globe/Globe.tsx";
import type { Globe as GlobeHandle, GlobeStats } from "../components/globe/scene.ts";
import { BUTTON, BUTTON_ICON, LABEL } from "../lib/button.ts";
import { SAMPLE_PLACES as PLACES } from "./globe-places.ts";

declare global {
  interface Window {
    /** For the e2e tests, which cannot look into a canvas. */
    globeStats?: () => GlobeStats | null;
  }
}

const nameOf = (id: string) => PLACES.find((place) => place.id === id)?.name ?? id;

/**
 * The trial of the globe before its design: what turns, zooms, opens and scrolls on a phone. The
 * sheet and the list are only as finished as that needs.
 */
export function GlobeSpike() {
  const [open, setOpen] = useState<string[]>([]);
  const [state, setState] = useState<GlobeState>("loading");
  const stage = useRef<HTMLDivElement>(null);
  const handle = useRef<GlobeHandle>(null);
  const opener = useRef<HTMLElement>(null);
  const chosen = open.length === 1 ? open[0]! : null;

  useEffect(() => {
    window.globeStats = () => handle.current?.stats() ?? null;
    return () => {
      delete window.globeStats;
    };
  }, []);

  const close = useCallback(() => {
    setOpen([]);
    opener.current?.focus({ preventScroll: true });
    opener.current = null;
  }, []);

  return (
    <div className="mx-auto flex w-full max-w-[120ch] flex-col gap-8 normal-case">
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_18rem] md:gap-8">
        <div ref={stage} className="h-[min(100vw,60svh)] scroll-mt-4 md:h-[70svh]">
          {state === "unavailable" ? (
            <p className="grid size-full place-items-center">No globe here. The list has it all.</p>
          ) : (
            <Globe
              places={PLACES}
              chosen={chosen}
              onSelect={setOpen}
              onState={setState}
              handle={handle}
            />
          )}
        </div>
        {open.length > 0 && <Sheet ids={open} onChoose={(id) => setOpen([id])} onClose={close} />}
      </div>
      <p className="text-xs text-muted-foreground">
        Earth: NASA Earth Observatory (Blue Marble: Next Generation, December 2004)
      </p>
      <Measurements handle={handle} state={state} />
      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-bold">All places</h2>
        <ul className="flex flex-col">
          {PLACES.map(({ id, name }) => (
            <li key={id}>
              <button
                type="button"
                className={`${BUTTON} ${LABEL} min-h-11 text-left`}
                aria-current={chosen === id ? "true" : undefined}
                onClick={(event) => {
                  opener.current = event.currentTarget;
                  setOpen([id]);
                  stage.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
                }}
              >
                {name}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** From this far down, letting go closes the sheet. */
const CLOSE_AFTER = 80;

/** Beside the globe from `md`, below it a sheet from the bottom; the globe stays usable. */
function Sheet({
  ids,
  onChoose,
  onClose,
}: {
  ids: string[];
  onChoose: (id: string) => void;
  onClose: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const start = useRef<number | null>(null);
  const [offset, setOffset] = useState(0);
  const key = ids.join();

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [key]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [onClose]);

  return (
    <section
      role="dialog"
      aria-labelledby="globe-sheet-title"
      style={{ transform: offset > 0 ? `translateY(${offset}px)` : undefined }}
      className={`border-foreground bg-background max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-10 max-md:max-h-[45svh] max-md:overflow-y-auto max-md:overscroll-contain max-md:border-t-2 md:border-l-2 ${offset > 0 ? "" : "max-md:transition-transform max-md:duration-300 max-md:starting:translate-y-full"}`}
    >
      <header
        className="sticky top-0 flex items-start gap-2 bg-background p-4 max-md:touch-none max-md:select-none"
        onPointerDown={(event) => {
          if (event.pointerType === "mouse" || (event.target as Element).closest("button")) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          start.current = event.clientY;
        }}
        onPointerMove={(event) => {
          if (start.current !== null) setOffset(Math.max(0, event.clientY - start.current));
        }}
        onPointerUp={() => {
          start.current = null;
          if (offset > CLOSE_AFTER) onClose();
          setOffset(0);
        }}
        onPointerCancel={() => {
          start.current = null;
          setOffset(0);
        }}
      >
        <span
          aria-hidden
          className="absolute top-1.5 left-1/2 h-1 w-10 -translate-x-1/2 bg-signal-muted md:hidden"
        />
        <h2
          ref={heading}
          id="globe-sheet-title"
          tabIndex={-1}
          className="min-w-0 flex-1 text-xl font-bold outline-none"
        >
          {ids.length === 1 ? nameOf(ids[0]!) : `${ids.length} places close together`}
        </h2>
        <button type="button" aria-label="Close" className={BUTTON_ICON} onClick={onClose}>
          <X aria-hidden />
        </button>
      </header>
      <div className="flex flex-col gap-4 px-4 pb-4">
        {ids.length > 1 ? (
          ids.map((id) => (
            <button
              key={id}
              type="button"
              className={`${BUTTON} ${LABEL} min-h-11 text-left`}
              onClick={() => onChoose(id)}
            >
              {nameOf(id)}
            </button>
          ))
        ) : (
          <>
            <div className="grid aspect-video place-items-center bg-tile text-xs">photo</div>
            <p>Sample text, long enough that the sheet scrolls on a phone.</p>
            <div className="grid aspect-video place-items-center bg-tile text-xs">photo</div>
          </>
        )}
      </div>
    </section>
  );
}

/** What the globe does right now, to be read on the phone in one's hand. */
function Measurements({
  handle,
  state,
}: {
  handle: React.RefObject<GlobeHandle | null>;
  state: GlobeState;
}) {
  const [stats, setStats] = useState<GlobeStats | null>(null);
  useEffect(() => {
    const timer = setInterval(() => setStats(handle.current?.stats() ?? null), 500);
    return () => clearInterval(timer);
  }, [handle]);

  const rows = {
    state,
    "frames per second": stats?.framesPerSecond?.toFixed(0) ?? "–",
    "slowest frame": stats?.slowestFrame ? `${stats.slowestFrame.toFixed(0)} ms` : "–",
    "frames drawn": stats?.frames ?? "–",
    canvas: stats ? `${stats.canvas.width} × ${stats.canvas.height}` : "–",
    texture: stats?.texture ?? "–",
    distance: stats?.view.distance.toFixed(2) ?? "–",
    "contexts lost": stats?.losses ?? "–",
  };
  return (
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 text-xs">
      {Object.entries(rows).map(([name, value]) => (
        <div key={name} className="contents">
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
