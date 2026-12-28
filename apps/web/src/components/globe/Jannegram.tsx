import { List, Minus, Plus } from "lucide-react";
import {
  type MouseEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { BUTTON, LABEL_SM } from "../../lib/button.ts";
import { Globe, type GlobeState } from "./Globe.tsx";
import { type JannegramPlace, PlacePopup, type PlaceTexts } from "./PlacePopup.tsx";
import type { Globe as GlobeHandle, GlobeZoom } from "./scene.ts";

export interface JannegramProps {
  /** As the list shows them. */
  places: JannegramPlace[];
  /** The place in the address, `?place=<id>`, if there is one with that id. */
  opened: string | null;
  /** The page's own path. */
  path: string;
  t: PlaceTexts & { places: string; closer: string; further: string };
}

/** From `lg` the list stands beside the globe, below it takes the place's half. */
const WIDE = "(min-width: 1024px)";
const ZOOM_STEP = 0.7;
const CONTROL = `${BUTTON} pointer-events-auto min-h-11 min-w-11 justify-center opacity-70 hover:opacity-100 hover:text-shadow-none focus-visible:opacity-100 aria-expanded:opacity-100 aria-disabled:cursor-default aria-disabled:opacity-40 [&_svg]:size-4`;

const watchWide = (onChange: () => void) => {
  const query = matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** A click that opens a new tab or window is the browser's. */
const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/**
 * Jannegram (design system: PageJannegram): half a globe on the bottom edge, the opened place above
 * it, and all places as a list of links. The page does not scroll. Without WebGL or JavaScript the
 * list is the page (variant `globe` in `global.css`).
 *
 * The opened place is in the address. However many one looks at, "back" closes the place; a place
 * opened by its own link closes without leaving the page.
 */
export function Jannegram({ places, opened, path, t }: JannegramProps) {
  const [placeId, setPlaceId] = useState(opened);
  const [isListOpen, setIsListOpen] = useState(false);
  /** The places of a marker that does not fall apart; null lists them all. */
  const [only, setOnly] = useState<string[] | null>(null);
  const [state, setState] = useState<GlobeState>("loading");
  const [zoom, setZoom] = useState<GlobeZoom | null>(null);
  const isWide = useSyncExternalStore(
    watchWide,
    () => matchMedia(WIDE).matches,
    () => true,
  );
  const globe = useRef<GlobeHandle>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const opener = useRef<HTMLElement>(null);

  const place = places.find(({ id }) => id === placeId) ?? null;
  const isStage = state !== "unavailable";
  const isListShown = isListOpen && (isWide || !place);
  const listed =
    isStage && isListShown && only ? places.filter(({ id }) => only.includes(id)) : places;
  const hrefOf = (id: string) => `${path}?place=${encodeURIComponent(id)}`;

  function open(id: string, from: HTMLElement | null) {
    if (id === placeId) return heading.current?.focus();
    opener.current = from;
    if (place) history.replaceState(history.state, "", hrefOf(id));
    else history.pushState({ isPlaceOpened: true }, "", hrefOf(id));
    setPlaceId(id);
    // The list of a marker belongs to its places; one opened with "Orte" stays.
    if (only && !only.includes(id)) {
      setOnly(null);
      setIsListOpen(false);
    }
  }

  const close = useCallback(() => {
    if (history.state?.isPlaceOpened) return history.back();
    history.replaceState(null, "", path);
    setPlaceId(null);
  }, [path]);

  /** Of places that share a marker the newest opens; the list has the others. */
  function select(ids: string[]) {
    // Newest first, as the list shows them.
    open(places.find(({ id }) => ids.includes(id))!.id, null);
    if (ids.length === 1) return;
    setOnly(ids);
    setIsListOpen(true);
  }

  function toggleList() {
    setOnly(null);
    setIsListOpen(!isListShown);
    if (isListShown || !place || isWide) return;
    opener.current = null;
    close();
  }

  useEffect(() => {
    const follow = () => setPlaceId(new URLSearchParams(location.search).get("place"));
    window.addEventListener("popstate", follow);
    return () => window.removeEventListener("popstate", follow);
  }, []);

  const isOpen = place !== null;
  useEffect(() => {
    if (!isOpen) return;
    const escape = (event: KeyboardEvent) => {
      // In the lightbox above the place it only closes the lightbox.
      if (event.key === "Escape" && !document.querySelector("dialog[open]")) close();
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [isOpen, close]);

  // The focus goes to an opened place and back to where it was opened.
  const shown = useRef(placeId);
  useEffect(() => {
    if (shown.current === placeId) return;
    shown.current = placeId;
    if (placeId !== null) heading.current?.focus();
    else (opener.current ?? toggle.current)?.focus();
  }, [placeId]);

  return (
    <div
      data-jannegram={state}
      data-stage={isStage || undefined}
      className="mx-auto flex w-full max-w-[80ch] flex-col gap-4 globe:absolute globe:inset-0 globe:block globe:max-w-none globe:overflow-hidden globe:[container-type:size]"
    >
      {isStage && (
        <>
          <div className="hidden globe:absolute globe:inset-0 globe:block">
            <Globe
              places={places}
              chosen={placeId}
              onSelect={select}
              onState={setState}
              onZoom={setZoom}
              handle={globe}
            />
          </div>
          <Controls isBehind={zoom?.behindControls} className="left-0">
            <button
              ref={toggle}
              type="button"
              aria-expanded={isListShown}
              aria-controls="places"
              onClick={toggleList}
              className={CONTROL}
            >
              <List aria-hidden />
              <span className={LABEL_SM}>{t.places}</span>
            </button>
          </Controls>
        </>
      )}
      {place && (
        <PlacePopup
          key={place.id}
          place={place}
          heading={heading}
          closeHref={path}
          onClose={close}
          t={t}
          className={`globe-cover relative max-h-96 globe:absolute globe:inset-x-0 globe:top-0 globe:z-2 globe:max-h-[max(50cqh,min(18rem,100cqh))] globe:px-2 globe:pb-1 ${isListShown ? "globe:lg:max-xl:left-80" : ""}`}
        />
      )}
      <ul
        id="places"
        className={`globe-cover flex flex-col globe:absolute globe:inset-x-0 globe:top-0 globe:z-1 globe:h-[50cqh] globe:touch-pan-y globe:overflow-y-auto globe:overscroll-contain globe:bg-background globe:px-4 globe:lg:right-auto globe:lg:h-auto globe:lg:max-h-[calc(100%-3rem)] globe:lg:w-80 ${isListShown ? "" : "globe:hidden"}`}
      >
        {listed.map(({ id, name, date }) => (
          <li key={id}>
            <a
              href={hrefOf(id)}
              aria-current={id === placeId ? "true" : undefined}
              onClick={(event) => {
                if (!isPlainClick(event)) return;
                event.preventDefault();
                open(id, event.currentTarget);
              }}
              className="group flex min-h-11 items-center justify-between gap-4 px-2 hover:bg-accent hover:text-on-accent globe:lg:min-h-9"
            >
              <span className="truncate text-base/6 normal-case group-hover:font-bold group-aria-[current]:font-bold group-aria-[current]:not-group-hover:text-accent-ink">
                {name}
              </span>
              {date && (
                <time dateTime={date.day} className="shrink-0 text-xs/4 font-light">
                  {date.text}
                </time>
              )}
            </a>
          </li>
        ))}
      </ul>
      {isStage && (
        <Controls isBehind={zoom?.behindControls} className="right-0">
          <p className="text-[0.6875rem]/4 normal-case opacity-70">NASA Earth Observatory</p>
          <button
            type="button"
            aria-label={t.further}
            aria-disabled={zoom?.farthest ?? true}
            onClick={() => globe.current?.zoomBy(1 / ZOOM_STEP)}
            className={CONTROL}
          >
            <Minus aria-hidden />
          </button>
          <button
            type="button"
            aria-label={t.closer}
            aria-disabled={zoom?.closest ?? true}
            onClick={() => globe.current?.zoomBy(ZOOM_STEP)}
            className={CONTROL}
          >
            <Plus aria-hidden />
          </button>
        </Controls>
      )}
    </div>
  );
}

/**
 * A corner of the bottom row; white with a dark glow where the globe lies behind it. Only its
 * buttons take the pointer: between them one still turns the globe and hits its markers.
 */
function Controls({
  isBehind = false,
  className,
  children,
}: {
  isBehind?: boolean;
  className: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={`pointer-events-none absolute bottom-0 hidden items-center px-2 globe:flex md:px-4 ${isBehind ? "globe-behind" : ""} ${className}`}
    >
      {children}
    </div>
  );
}
