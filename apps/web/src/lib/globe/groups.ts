import {
  type Coordinates,
  degreesPerPixel,
  directionOf,
  MAX_DISTANCE,
  MIN_DISTANCE,
  type Point,
  project,
  type Size,
  type View,
} from "./view.ts";

export interface Place {
  id: string;
  coordinates: Coordinates;
}

/** Places drawn as one marker, because their own would overlap. */
export interface Group {
  ids: string[];
  center: Coordinates;
}

/** The side of a touch target in pixels: no two markers are closer in the middle of the globe. */
export const TARGET = 44;
/** Markers this close to the horizon have faded out and cannot be hit. */
export const MIN_FACING = 0.08;

/** The groups change in steps of the zoom, not with every pixel of it. */
const STEPS_PER_DOUBLING = 4;
export const groupingStep = (distance: number) =>
  Math.ceil(Math.log2(distance - 1) * STEPS_PER_DOUBLING - 1e-9);
const distanceOf = (step: number) => 1 + 2 ** (step / STEPS_PER_DOUBLING);

type Vector = [number, number, number];
const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (a: Vector, b: Vector): Vector => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const normalized = (vector: Vector): Vector => {
  const length = Math.hypot(...vector);
  return [vector[0] / length, vector[1] / length, vector[2] / length];
};
const coordinatesOf = ([x, y, z]: Vector): Coordinates => ({
  latitude: (Math.asin(y) * 180) / Math.PI,
  longitude: (Math.atan2(-z, x) * 180) / Math.PI,
});

/** Joins the two closest until every pair is at least a touch target apart. */
export function groupPlaces(places: Place[], distance: number, size: Size): Group[] {
  const step = distanceOf(groupingStep(distance));
  const closest = Math.cos((TARGET * degreesPerPixel(step, size) * Math.PI) / 180);
  const groups = places.map(({ id, coordinates }) => {
    const direction = directionOf(coordinates);
    return { ids: [id], sum: direction, direction, coordinates };
  });

  for (;;) {
    let pair: [number, number] | null = null;
    let nearest = closest;
    for (let a = 0; a < groups.length; a++) {
      for (let b = a + 1; b < groups.length; b++) {
        const near = dot(groups[a]!.direction, groups[b]!.direction);
        if (near > nearest) [nearest, pair] = [near, [a, b]];
      }
    }
    if (!pair) break;
    const [first, second] = [groups[pair[0]]!, groups.splice(pair[1], 1)[0]!];
    const sum = add(first.sum, second.sum);
    const direction = normalized(sum);
    const ids = [...first.ids, ...second.ids];
    groups[pair[0]] = { ids, sum, direction, coordinates: coordinatesOf(direction) };
  }
  return groups.map(({ ids, coordinates }) => ({ ids, center: coordinates }));
}

/**
 * How close one has to come for a group to fall apart, or for a single place to stand alone; null
 * if it never does. Never further away than now.
 */
export function distanceToSplit(
  ids: string[],
  places: Place[],
  distance: number,
  size: Size,
): number | null {
  for (let step = groupingStep(distance); ; step--) {
    // The first step may lie above the current distance, the last one below the closest.
    const candidate = Math.max(Math.min(distanceOf(step), distance), MIN_DISTANCE);
    const group = groupPlaces(places, candidate, size).find((each) => each.ids.includes(ids[0]!));
    const isSplit =
      ids.length === 1 ? group?.ids.length === 1 : !ids.every((id) => group?.ids.includes(id));
    if (isSplit) return candidate;
    if (candidate === MIN_DISTANCE) return null;
  }
}

/** The marker closest to a point on the stage, if one is within reach. */
export function groupAt(
  point: Point,
  groups: Group[],
  view: View,
  size: Size,
  reach: number,
): Group | null {
  let nearest: Group | null = null;
  let shortest = reach;
  for (const group of groups) {
    const { x, y, facing } = project(group.center, view, size);
    const distance = Math.hypot(x - point.x, y - point.y);
    if (facing < MIN_FACING || distance > shortest) continue;
    [nearest, shortest] = [group, distance];
  }
  return nearest;
}

/** The whole globe above the middle of all places. */
export function overviewOf(places: Place[]): View {
  const sum = places.map(({ coordinates }) => directionOf(coordinates)).reduce(add, [0, 0, 0]);
  // No places, or places all around: Europe is as good as any.
  if (Math.hypot(...sum) < 1e-6) return { latitude: 20, longitude: 10, distance: MAX_DISTANCE };
  const { latitude, longitude } = coordinatesOf(normalized(sum));
  // Not over a pole, however far north the places are.
  return { latitude: Math.max(-50, Math.min(50, latitude)), longitude, distance: MAX_DISTANCE };
}
