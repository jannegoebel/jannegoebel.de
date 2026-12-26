/** Milliseconds without scrolling after which a carousel stands still. */
const STILL = 200;

/**
 * Turns the carousels `GalleryView` renders, on the website and in the dashboard's preview: the
 * buttons scroll by one image, and the counter follows however the track was scrolled. Listens on
 * `root`, so carousels that come and go inside it need nothing. Returns what brings buttons and
 * counters up to date after the images changed, and what stops it all.
 */
export function setUpCarousels(root: HTMLElement): { update: () => void; stop: () => void } {
  /** Where a carousel is turning to, and when it last moved: `scrollLeft` is not there yet. */
  const turning = new WeakMap<Element, { target: number; at: number }>();
  const onClick = (event: Event) => {
    const button = (event.target as Element).closest<HTMLElement>("[data-carousel-turn]");
    const carousel = button?.closest("[data-carousel]");
    if (!button || !carousel) return;
    const { track, step, index, last } = positionOf(carousel);
    const turn = turning.get(carousel);
    // A quick second click goes on from there, not from the image that is just leaving.
    const from = turn && performance.now() - turn.at < STILL ? turn.target : index;
    const next = from + (button.dataset.carouselTurn === "next" ? 1 : -1);
    const target = Math.max(0, Math.min(next, last));
    turning.set(carousel, { target, at: performance.now() });
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: target * step, behavior: calm ? "instant" : "smooth" });
  };
  const onScroll = (event: Event) => {
    // No `instanceof`: the preview's elements belong to the window of its iframe.
    const carousel = (event.target as Element).parentElement;
    if (!carousel?.matches("[data-carousel]")) return;
    const turn = turning.get(carousel);
    if (turn && performance.now() - turn.at < STILL) turn.at = performance.now();
    show(carousel);
  };
  const update = () => {
    for (const carousel of root.querySelectorAll("[data-carousel]")) show(carousel);
  };
  root.addEventListener("click", onClick);
  // Scrolling does not bubble.
  root.addEventListener("scroll", onScroll, { capture: true, passive: true });
  update();
  return {
    update,
    stop: () => {
      root.removeEventListener("click", onClick);
      root.removeEventListener("scroll", onScroll, { capture: true });
    },
  };
}

function positionOf(carousel: Element) {
  const track = carousel.querySelector<HTMLElement>("[data-scroll-x]")!;
  const [first, second] = track.children as HTMLCollectionOf<HTMLElement>;
  const step = first && second ? second.offsetLeft - first.offsetLeft : 0;
  const last = track.childElementCount - 1;
  const index = step > 0 ? Math.min(Math.round(track.scrollLeft / step), last) : 0;
  return { track, step, index, last };
}

function show(carousel: Element) {
  const { index, last } = positionOf(carousel);
  const current = carousel.querySelector("[data-carousel-current]");
  // One image has no controls.
  if (!current) return;
  // Written only when it changes: it is announced.
  if (current.textContent !== String(index + 1)) current.textContent = String(index + 1);
  for (const button of carousel.querySelectorAll<HTMLElement>("[data-carousel-turn]")) {
    const end = button.dataset.carouselTurn === "next" ? last : 0;
    button.setAttribute("aria-disabled", String(index === end));
  }
}
