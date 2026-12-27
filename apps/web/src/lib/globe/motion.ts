import { type Point, shortestTurn, type View } from "./view.ts";

/** How long the globe keeps turning after a throw, in milliseconds. */
const GLIDE = 325;
/** Movements older than this say nothing about the throw. */
const THROW_WINDOW = 100;

export interface Sample extends Point {
  time: number;
}

/** Pixels per millisecond at the end of a drag; nothing if the finger rested before it let go. */
export function throwVelocity(samples: Sample[], now: number): Point {
  const recent = samples.filter(({ time }) => now - time <= THROW_WINDOW);
  const [first, last] = [recent[0], recent.at(-1)];
  if (!first || !last || last.time === first.time) return { x: 0, y: 0 };
  // Until now, not until the last movement: a finger that stopped sends none.
  const elapsed = now - first.time;
  return { x: (last.x - first.x) / elapsed, y: (last.y - first.y) / elapsed };
}

/** One step of the glide after a throw: how far it goes, and how fast it still is. */
export function glide(velocity: Point, elapsed: number): { move: Point; velocity: Point } {
  const left = Math.exp(-elapsed / GLIDE);
  const way = GLIDE * (1 - left);
  return {
    move: { x: velocity.x * way, y: velocity.y * way },
    velocity: { x: velocity.x * left, y: velocity.y * left },
  };
}

/** Slower than this, a glide has ended: less than a pixel per frame. */
export const isResting = ({ x, y }: Point) => Math.hypot(x, y) < 0.02;

/** A flight takes longer the further it goes, in milliseconds. */
export function flightTime(from: View, to: View): number {
  const turn = Math.hypot(shortestTurn(to.longitude - from.longitude), to.latitude - from.latitude);
  return 400 + Math.min(turn, 180) * 4;
}

/** The view on the way from one to the other, `progress` from 0 to 1, the short way round. */
export function flight(from: View, to: View, progress: number): View {
  if (progress >= 1) return to;
  const eased = progress < 0.5 ? 4 * progress ** 3 : 1 - (2 - 2 * progress) ** 3 / 2;
  const turn = shortestTurn(to.longitude - from.longitude);
  return {
    latitude: from.latitude + (to.latitude - from.latitude) * eased,
    longitude: shortestTurn(from.longitude + turn * eased),
    // By factors, so that the zoom feels even.
    distance: 1 + (from.distance - 1) * ((to.distance - 1) / (from.distance - 1)) ** eased,
  };
}
