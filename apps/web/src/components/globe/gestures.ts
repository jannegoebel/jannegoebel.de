import { type Sample, throwVelocity } from "../../lib/globe/motion.ts";
import type { Point } from "../../lib/globe/view.ts";

/** A finger wobbles; up to this many pixels a press is still a tap. */
const TAP_SLOP = 8;
/** How much one pixel of the wheel zooms; a pinch on a trackpad arrives in much smaller steps. */
const WHEEL_SPEED = { scroll: 0.002, pinch: 0.01 };
const MAX_WHEEL_STEP = 0.25;
/** Firefox counts a wheel in lines. */
const LINE_HEIGHT = 16;

interface Handlers {
  /** A finger or button went down: whatever moves on its own stops. */
  onPress: () => void;
  onDrag: (move: Point) => void;
  /** By a factor of the height above the ground. */
  onZoom: (factor: number) => void;
  onTap: (point: Point) => void;
  /** The end of a drag, in pixels per millisecond; at rest if the browser took the finger. */
  onRelease: (velocity: Point) => void;
  /** Where the mouse rests; null when it left or turns the globe. */
  onHover: (point: Point | null) => void;
}

/** Safari's own pinch events, for the trackpad of a Mac; other browsers send `wheel` with Ctrl. */
interface GestureEvent extends UIEvent {
  scale: number;
}

/**
 * Turning with one finger or the mouse, zooming with two or the wheel. The page around the globe
 * does not scroll, so every gesture is the globe's (`touch-action: none` on the element).
 */
export function listenToGestures(element: HTMLElement, handlers: Handlers): () => void {
  const listening = new AbortController();
  const { signal } = listening;
  const pointers = new Map<number, Point>();
  let press: Point | null = null;
  let samples: Sample[] = [];

  const pointOf = (event: PointerEvent): Point => {
    const box = element.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  };
  /** The middle of all fingers, and how far apart the first two are. */
  const hand = () => {
    const [first, second = first] = [...pointers.values()] as [Point, Point?];
    return {
      center: { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 },
      span: Math.hypot(first.x - second.x, first.y - second.y),
    };
  };

  const isTap = (point: Point) =>
    press !== null && Math.hypot(point.x - press.x, point.y - press.y) <= TAP_SLOP;

  function down(event: PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    element.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, pointOf(event));
    // A second finger is a gesture, never a tap.
    press = pointers.size === 1 ? pointOf(event) : null;
    samples = [];
    handlers.onHover(null);
    handlers.onPress();
  }

  function move(event: PointerEvent) {
    const point = pointOf(event);
    if (!pointers.has(event.pointerId)) {
      if (event.pointerType === "mouse") handlers.onHover(point);
      return;
    }
    if (press) {
      if (isTap(point)) return;
      // From here on, without a jump over the slop.
      press = null;
      pointers.set(event.pointerId, point);
      return;
    }
    const before = hand();
    pointers.set(event.pointerId, point);
    const after = hand();
    handlers.onDrag({ x: after.center.x - before.center.x, y: after.center.y - before.center.y });
    if (before.span > 0 && after.span > 0) handlers.onZoom(before.span / after.span);
    samples = [...samples.slice(-20), { ...after.center, time: event.timeStamp }];
  }

  function up(event: PointerEvent) {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size > 0) {
      // One finger stays and goes on turning, from where it is.
      samples = [];
      return;
    }
    const tapped = isTap(pointOf(event));
    press = null;
    handlers.onRelease(throwVelocity(samples, event.timeStamp));
    if (tapped) handlers.onTap(pointOf(event));
  }

  function cancel(event: PointerEvent) {
    if (!pointers.delete(event.pointerId) || pointers.size > 0) return;
    press = null;
    handlers.onRelease({ x: 0, y: 0 });
  }

  element.addEventListener("pointerdown", down, { signal });
  element.addEventListener("pointermove", move, { signal });
  element.addEventListener("pointerup", up, { signal });
  element.addEventListener("pointercancel", cancel, { signal });
  element.addEventListener("pointerleave", () => handlers.onHover(null), { signal });
  // Comes after a tap too, and would take the focus away from the place that has just opened.
  element.addEventListener("mousedown", (event) => event.preventDefault(), { signal });

  element.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const pixels =
        event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT : 1);
      const step = pixels * (event.ctrlKey ? WHEEL_SPEED.pinch : WHEEL_SPEED.scroll);
      handlers.onZoom(Math.exp(Math.max(-MAX_WHEEL_STEP, Math.min(MAX_WHEEL_STEP, step))));
    },
    { signal, passive: false },
  );

  let scale = 1;
  const pinch = (event: Event) => {
    event.preventDefault();
    // On a phone the fingers have already done it.
    if (pointers.size > 0) return;
    const next = (event as GestureEvent).scale;
    if (event.type === "gesturechange") handlers.onZoom(scale / next);
    scale = next;
  };
  element.addEventListener("gesturestart", pinch, { signal, passive: false });
  element.addEventListener("gesturechange", pinch, { signal, passive: false });

  return () => listening.abort();
}
