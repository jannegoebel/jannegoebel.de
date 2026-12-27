import { useEffect, useRef, useState } from "react";
import { overviewOf, type Place } from "../../lib/globe/groups.ts";
import type { View } from "../../lib/globe/view.ts";
import { createGlobe, type Globe as GlobeHandle } from "./scene.ts";

/** `unavailable`: no WebGL, or the earth did not load. */
export type GlobeState = "loading" | "ready" | "unavailable";

interface Props {
  /** Must stay the same array: a new one starts a new globe. */
  places: Place[];
  /** The place the globe flies to and marks. */
  chosen: string | null;
  /** One place, or several that stay one marker however close one comes. */
  onSelect: (ids: string[]) => void;
  onState?: (state: GlobeState) => void;
  /** The running globe, for a page that measures it. */
  handle?: React.RefObject<GlobeHandle | null>;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/**
 * The globe on a stage as large as its parent. A canvas says nothing to a screen reader, so it is
 * hidden from them; the page lists the same places as links.
 */
export function Globe({ places, chosen, onSelect, onState, handle }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const globe = useRef<GlobeHandle>(null);
  const [state, setState] = useState<GlobeState>("loading");
  /** Where a globe that lost its WebGL context stood; its successor goes on from there. */
  const [lost, setLost] = useState<{ view: View; spin: boolean } | null>(null);
  // Read when something happens, not when the globe starts.
  const latest = useRef({ chosen, onSelect, onState });
  useEffect(() => {
    latest.current = { chosen, onSelect, onState };
  });

  useEffect(() => {
    const change = (next: GlobeState) => {
      setState(next);
      latest.current.onState?.(next);
    };
    const reducedMotion = matchMedia(REDUCED_MOTION);
    const created = createGlobe(stage.current!, {
      places,
      view: lost?.view ?? overviewOf(places),
      spin: lost?.spin ?? true,
      reducedMotion: reducedMotion.matches,
      onSelect: (ids) => latest.current.onSelect(ids),
      onReady: () => change("ready"),
      onFailed: () => change("unavailable"),
      onLost: setLost,
    });
    if (!created) return change("unavailable");
    globe.current = created;
    if (handle) handle.current = created;
    if (latest.current.chosen) created.choose(latest.current.chosen);

    const follow = () => created.setReducedMotion(reducedMotion.matches);
    reducedMotion.addEventListener("change", follow);
    return () => {
      reducedMotion.removeEventListener("change", follow);
      created.dispose();
      globe.current = null;
      if (handle) handle.current = null;
    };
  }, [places, lost, handle]);

  useEffect(() => {
    globe.current?.choose(chosen);
  }, [chosen]);

  return <div ref={stage} data-globe={state} className="relative size-full" />;
}
