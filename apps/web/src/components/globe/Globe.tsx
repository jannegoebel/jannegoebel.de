import { type RefObject, useEffect, useRef, useState } from "react";
import { overviewOf, type Place } from "../../lib/globe/groups.ts";
import { MAX_DISTANCE, type View } from "../../lib/globe/view.ts";
import "./globe.css";
import type { Globe as GlobeHandle, GlobeZoom } from "./scene.ts";

/** `unavailable`: no WebGL, or the globe or its earth did not load. */
export type GlobeState = "loading" | "ready" | "unavailable";

interface Props {
  /** Must stay the same array: a new one starts a new globe. */
  places: Place[];
  /** The place the globe turns to and marks. */
  chosen: string | null;
  /** One place, or several that stay one marker however close one comes. */
  onSelect: (ids: string[]) => void;
  onState: (state: GlobeState) => void;
  onZoom: (zoom: GlobeZoom) => void;
  /** The running globe, for the buttons that zoom. */
  handle: RefObject<GlobeHandle | null>;
}

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

/** Where a new globe starts: at the place of a shared link, else above all places. */
function firstView(places: Place[], chosen: string | null): View {
  const place = places.find(({ id }) => id === chosen);
  return place ? { ...place.coordinates, distance: MAX_DISTANCE } : overviewOf(places);
}

/**
 * The globe on a stage as large as its parent; three.js arrives only here, after the page. A canvas
 * says nothing to a screen reader, so it is hidden from them; the page lists the places as links.
 */
export function Globe({ places, chosen, onSelect, onState, onZoom, handle }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const [isLoading, setIsLoading] = useState(true);
  /** Where a globe that lost its WebGL context stood; its successor goes on from there. */
  const [lost, setLost] = useState<View | null>(null);
  // Read when something happens, not when the globe starts.
  const latest = useRef({ chosen, onSelect, onState, onZoom });
  useEffect(() => {
    latest.current = { chosen, onSelect, onState, onZoom };
  });

  useEffect(() => {
    let isGone = false;
    const reducedMotion = matchMedia(REDUCED_MOTION);
    const follow = () => handle.current?.setReducedMotion(reducedMotion.matches);
    const fail = () => {
      if (!isGone) latest.current.onState("unavailable");
    };
    void import("./scene.ts").then(({ createGlobe }) => {
      if (isGone) return;
      handle.current = createGlobe(stage.current!, {
        places,
        view: lost ?? firstView(places, latest.current.chosen),
        chosen: latest.current.chosen,
        reducedMotion: reducedMotion.matches,
        onSelect: (ids) => latest.current.onSelect(ids),
        onZoom: (zoom) => latest.current.onZoom(zoom),
        onReady: () => {
          setIsLoading(false);
          latest.current.onState("ready");
        },
        onFailed: fail,
        // A copy: an untouched successor hands back the very view it got, and must be replaced too.
        onLost: (view) => setLost({ ...view }),
      });
      if (!handle.current) fail();
    }, fail);
    reducedMotion.addEventListener("change", follow);
    return () => {
      isGone = true;
      reducedMotion.removeEventListener("change", follow);
      handle.current?.dispose();
      handle.current = null;
    };
  }, [places, lost, handle]);

  useEffect(() => {
    handle.current?.choose(chosen);
  }, [chosen, handle]);

  return (
    <div ref={stage} className="relative size-full">
      {isLoading && (
        <div className="absolute bottom-0 left-1/2 h-[50cqh] w-[100cqh] -translate-x-1/2 rounded-t-[50cqh] bg-skeleton" />
      )}
    </div>
  );
}
