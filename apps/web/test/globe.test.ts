import assert from "node:assert/strict";
import { test } from "node:test";
import {
  distanceToSplit,
  groupAt,
  groupPlaces,
  overviewOf,
  type Place,
  TARGET,
} from "../src/lib/globe/groups.ts";
import { flight, flightTime, glide, isResting, throwVelocity } from "../src/lib/globe/motion.ts";
import {
  degreesPerPixel,
  directionOf,
  drag,
  MAX_DISTANCE,
  MIN_DISTANCE,
  project,
  shortestTurn,
  textureWidthFor,
  verticalFieldOfView,
  type View,
  zoom,
} from "../src/lib/globe/view.ts";

const PHONE = { width: 370, height: 400 };
const view: View = { latitude: 50, longitude: 10, distance: 3 };
const place = (id: string, latitude: number, longitude: number): Place => ({
  id,
  coordinates: { latitude, longitude },
});
const close = (actual: number, expected: number, within = 1e-6) =>
  assert.ok(Math.abs(actual - expected) <= within, `${actual} is not ${expected}`);
const idsOf = (groups: { ids: string[] }[]) =>
  groups.map(({ ids }) => ids.toSorted().join("+")).sort();

test("places sit where three.js puts the texture", () => {
  const expected = [
    [0, 0, [1, 0, 0]],
    [0, 90, [0, 0, -1]],
    [90, 0, [0, 1, 0]],
  ] as const;
  for (const [latitude, longitude, direction] of expected) {
    directionOf({ latitude, longitude }).forEach((value, axis) => close(value, direction[axis]!));
  }
});

test("what the camera looks at is in the middle, east is right and north is up", () => {
  const middle = project(view, view, PHONE);
  assert.deepEqual([middle.x, middle.y], [185, 200]);
  close(middle.facing, 1);
  assert.ok(project({ latitude: 50, longitude: 15 }, view, PHONE).x > 185);
  assert.ok(project({ latitude: 55, longitude: 10 }, view, PHONE).y < 200);
  assert.ok(project({ latitude: -50, longitude: -170 }, view, PHONE).facing < 0);
});

test("the globe fits the shorter side", () => {
  // The horizon of the whole globe, seen from above the equator.
  const above = { latitude: 0, longitude: 0, distance: MAX_DISTANCE };
  const horizon = (Math.acos(1 / MAX_DISTANCE) * 180) / Math.PI;
  for (const size of [PHONE, { width: 1600, height: 700 }]) {
    const { x, facing } = project({ latitude: 0, longitude: horizon }, above, size);
    close(facing, 0);
    const radius = x - size.width / 2;
    const side = Math.min(size.width, size.height);
    assert.ok(radius > side * 0.4 && radius < side * 0.5, `${radius} of ${side}`);
  }
  close(verticalFieldOfView({ width: 500, height: 500 }), 30);
  assert.ok(verticalFieldOfView(PHONE) > 30);
});

test("the ground follows the finger", () => {
  const equator = { latitude: 0, longitude: 0, distance: 3 };
  const turned = drag(equator, { x: 20, y: 10 }, PHONE);
  const { x, y } = project({ latitude: 0, longitude: 0 }, turned, PHONE);
  close(x, 205, 0.5);
  close(y, 210, 0.5);
});

test("dragging stops short of the poles and goes on across the date line", () => {
  assert.equal(drag(view, { x: 0, y: 5_000 }, PHONE).latitude, 85);
  assert.equal(drag(view, { x: 0, y: -5_000 }, PHONE).latitude, -85);
  const fiji = { latitude: 0, longitude: 179.9, distance: 3 };
  assert.ok(drag(fiji, { x: -20, y: 0 }, PHONE).longitude < -170);
  assert.deepEqual([190, -190, 370, -540].map(shortestTurn), [-170, 170, 10, -180]);
});

test("zooming works on the height above the ground, within limits", () => {
  assert.equal(zoom(view, 0.5).distance, 2);
  assert.equal(zoom(view, 0.01).distance, MIN_DISTANCE);
  assert.equal(zoom(view, 100).distance, MAX_DISTANCE);
});

test("the large texture only where the small one would blur", () => {
  assert.equal(textureWidthFor(MAX_DISTANCE, PHONE, 2), 2048);
  assert.equal(textureWidthFor(MIN_DISTANCE, PHONE, 2), 4096);
  assert.equal(textureWidthFor(MAX_DISTANCE, { width: 800, height: 670 }, 2), 4096);
});

test("a throw is as fast as the last movements, and nothing after a rest", () => {
  const samples = [
    { x: 500, y: 0, time: 0 },
    { x: 0, y: 0, time: 200 },
    { x: 40, y: 20, time: 240 },
  ];
  assert.deepEqual(throwVelocity(samples, 240), { x: 1, y: 0.5 });
  assert.deepEqual(throwVelocity(samples, 400), { x: 0, y: 0 });
  assert.deepEqual(throwVelocity([], 0), { x: 0, y: 0 });
});

test("a glide is the same however often it is drawn, and comes to rest", () => {
  const start = { x: 1, y: -0.5 };
  const once = glide(start, 100);
  const first = glide(start, 40);
  const second = glide(first.velocity, 60);
  close(first.move.x + second.move.x, once.move.x);
  close(second.velocity.y, once.velocity.y);
  assert.equal(isResting(start), false);
  assert.equal(isResting(glide(start, 5_000).velocity), true);
});

test("a flight takes the short way and arrives exactly", () => {
  const from = { latitude: 0, longitude: 170, distance: 4 };
  const to = { latitude: 10, longitude: -170, distance: 2 };
  const half = flight(from, to, 0.5);
  close(Math.abs(half.longitude), 180);
  close(half.latitude, 5);
  close(half.distance, 1 + Math.sqrt(3));
  assert.ok(flight(from, to, 0.25).latitude < 2.5);
  assert.equal(flight(from, to, 1), to);
  assert.ok(flightTime(from, to) < flightTime(from, { ...to, longitude: 0 }));
});

const PLACES = [
  place("berlin", 52.52, 13.38),
  place("potsdam", 52.4, 13.04),
  place("rome", 41.89, 12.49),
  place("sydney", -33.86, 151.22),
];

test("markers that would overlap become one, and no two are closer than a finger", () => {
  assert.deepEqual(idsOf(groupPlaces(PLACES, MAX_DISTANCE, PHONE)), [
    "berlin+potsdam+rome",
    "sydney",
  ]);
  assert.deepEqual(idsOf(groupPlaces(PLACES, MIN_DISTANCE, PHONE)), [
    "berlin+potsdam",
    "rome",
    "sydney",
  ]);

  // A dense field: 100 places a degree apart.
  const field = Array.from({ length: 100 }, (_, index) =>
    place(String(index), 45 + Math.floor(index / 10), index % 10),
  );
  for (const distance of [MIN_DISTANCE, 2, 3, MAX_DISTANCE]) {
    const groups = groupPlaces(field, distance, PHONE);
    assert.equal(groups.flatMap(({ ids }) => ids).length, 100);
    const apart = TARGET * degreesPerPixel(distance, PHONE);
    for (const [index, a] of groups.entries()) {
      for (const b of groups.slice(index + 1)) {
        const [u, v] = [directionOf(a.center), directionOf(b.center)];
        const angle = Math.acos(u[0] * v[0] + u[1] * v[1] + u[2] * v[2]) * (180 / Math.PI);
        assert.ok(angle >= apart - 1e-6, `${angle} at ${distance}`);
      }
    }
  }
});

test("a group knows how close one has to come, or that it is of no use", () => {
  const distance = distanceToSplit(["berlin", "potsdam", "rome"], PLACES, MAX_DISTANCE, PHONE)!;
  assert.ok(distance < MAX_DISTANCE && distance > MIN_DISTANCE);
  assert.equal(groupPlaces(PLACES, distance, PHONE).length, 3);
  assert.equal(distanceToSplit(["berlin", "potsdam"], PLACES, MAX_DISTANCE, PHONE), null);
  // A single place: already alone, alone from closer, never alone.
  assert.equal(distanceToSplit(["sydney"], PLACES, 3, PHONE), 3);
  assert.equal(distanceToSplit(["rome"], PLACES, MAX_DISTANCE, PHONE), distance);
  assert.equal(distanceToSplit(["berlin"], PLACES, 3, PHONE), null);
});

test("a tap hits the closest marker within reach, never one behind the horizon", () => {
  const groups = groupPlaces(PLACES, 3, PHONE);
  const rome = groups.find(({ ids }) => ids.includes("rome"))!;
  const { x, y } = project(rome.center, view, PHONE);
  assert.equal(groupAt({ x: x + 10, y }, groups, view, PHONE, 22), rome);
  assert.equal(groupAt({ x: x + 200, y }, groups, view, PHONE, 22), null);
  const behind = project(PLACES[3]!.coordinates, view, PHONE);
  assert.equal(groupAt(behind, groups, view, PHONE, 5), null);
});

test("starts above the middle of all places, but not above a pole", () => {
  const europe = overviewOf(PLACES.slice(0, 3));
  assert.ok(europe.latitude > 45 && europe.latitude < 50);
  assert.ok(europe.longitude > 12 && europe.longitude < 14);
  assert.equal(europe.distance, MAX_DISTANCE);
  assert.equal(overviewOf([place("svalbard", 78, 15)]).latitude, 50);
  const anywhere = { latitude: 20, longitude: 10, distance: MAX_DISTANCE };
  assert.deepEqual(overviewOf([]), anywhere);
});
