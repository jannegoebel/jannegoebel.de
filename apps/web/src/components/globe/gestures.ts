import { type Sample, throwVelocity } from "../../lib/globe/motion.ts";
import type { Point } from "../../lib/globe/view.ts";

/** A finger wobbles; up to this many pixels a press is still a tap. */
const TAP_SLOP = 8;

interface Handlers {
  /** A finger or button went down: whatever moves on its own stops. */
  onPress: () => void;
  onDrag: (move: Point) => void;
  /** By a factor of the height above the ground. */
  onZoom: (factor: number) => void;
  onTap: (point: Point, touch: boolean) => void;
  /** The end of a drag, in pixels per millisecond. */
  onThrow: (velocity: Point) => void;
  /** The browser took the finger over, to scroll the page. */
  onCancel: () => void;
  /** Where the mouse rests; null when it left or turns the globe. */
  onHover: (point: Point | null) => void;
}

/** Safari's own pinch events, for the trackpad of a Mac; other browsers send `wheel` with Ctrl. */
interface GestureEvent extends UIEvent {
  scale: number;
}

/**
 * Turning and zooming that leave the page its scrolling. With `touch-action: pan-y` the browser
 * decides at the start of a touch: upwards or downwards it scrolls and cancels the pointer,
 * sideways the finger is ours, from then on in every direction. Two fingers are always ours.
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
      // The browser tells a little late that it scrolls; until then the globe must not nod.
      const isSideways = Math.abs(point.x - press.x) > Math.abs(point.y - press.y);
      if (event.pointerType === "touch" && !isSideways) return;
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
    } else if (isTap(pointOf(event))) {
      handlers.onTap(pointOf(event), event.pointerType === "touch");
    } else if (press) {
      // Upwards or downwards, but the browser did not scroll.
      handlers.onCancel();
    } else {
      handlers.onThrow(throwVelocity(samples, event.timeStamp));
    }
    press = null;
  }

  function cancel(event: PointerEvent) {
    if (!pointers.delete(event.pointerId) || pointers.size > 0) return;
    press = null;
    handlers.onCancel();
  }

  element.addEventListener("pointerdown", down, { signal });
  element.addEventListener("pointermove", move, { signal });
  element.addEventListener("pointerup", up, { signal });
  element.addEventListener("pointercancel", cancel, { signal });
  element.addEventListener("pointerleave", () => handlers.onHover(null), { signal });

  // Two fingers neither scroll nor zoom the page.
  const keepTwoFingers = (event: TouchEvent) => {
    if (event.touches.length > 1 && event.cancelable) event.preventDefault();
  };
  element.addEventListener("touchstart", keepTwoFingers, { signal, passive: false });
  element.addEventListener("touchmove", keepTwoFingers, { signal, passive: false });

  element.addEventListener(
    "wheel",
    (event) => {
      // Without Ctrl it scrolls the page. A pinch on a trackpad arrives with Ctrl.
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      handlers.onZoom(Math.exp(Math.max(-0.25, Math.min(0.25, event.deltaY * 0.01))));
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
