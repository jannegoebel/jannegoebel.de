/** A place on the earth in degrees, north and east positive. */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

/**
 * What the globe shows: the point on the earth in the middle of the lower half of the stage, seen
 * from a distance to the earth's centre in earth radii.
 */
export interface View extends Coordinates {
  distance: number;
}

/** The stage in CSS pixels. */
export interface Size {
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

const RADIANS = Math.PI / 180;

/**
 * The camera of v2: the globe's centre lies on the bottom edge of the stage, so only its upper half
 * shows, and across the height of the stage lie 50 degrees.
 */
export const FIELD_OF_VIEW = 50;
const HALF_VIEW = Math.tan((FIELD_OF_VIEW / 2) * RADIANS);
/** From how far away the dome is as high as this part of the stage. */
const distanceForDome = (height: number) => 1 / Math.sin(Math.atan(2 * height * HALF_VIEW));
/** Half the stage; the other half is free for an opened place. */
export const MAX_DISTANCE = distanceForDome(0.5);
/** The whole stage. */
export const MIN_DISTANCE = distanceForDome(1);
/** Short of the poles, where east and west lose their meaning. */
const MAX_LATITUDE = 85;

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Pixels per earth radius, one earth radius in front of the camera. */
const focalLength = ({ height }: Size) => height / (2 * HALF_VIEW);

/** How wide the dome is at the bottom edge, from its middle, in pixels. */
export const domeRadius = (distance: number, size: Size) =>
  focalLength(size) / Math.sqrt(distance ** 2 - 1);

/** The angle at the earth's centre between the camera and what lies a quarter up the stage. */
function tiltOf(distance: number): number {
  const slope = HALF_VIEW / 2;
  return Math.asin((slope * distance) / Math.hypot(1, slope)) - Math.atan(slope);
}

/** The latitude the camera stands above, below the one it shows and never over a pole. */
export const cameraLatitude = ({ latitude, distance }: View) =>
  clamp(latitude - tiltOf(distance) / RADIANS, -MAX_LATITUDE, MAX_LATITUDE);

/** Degrees on the earth below one pixel, sideways, where the view points. */
export const degreesPerPixel = (distance: number, size: Size) =>
  (distance - Math.cos(tiltOf(distance))) / focalLength(size) / RADIANS;

/** The direction of a place from the earth's centre, as three.js wraps a texture around a sphere. */
export function directionOf({ latitude, longitude }: Coordinates): [number, number, number] {
  const [lat, lon] = [latitude * RADIANS, longitude * RADIANS];
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), -Math.cos(lat) * Math.sin(lon)];
}

/** The way round the earth that is shorter: between -180 and 180 degrees. */
export const shortestTurn = (degrees: number) => ((((degrees + 180) % 360) + 360) % 360) - 180;

/**
 * Where a place appears on the stage, and how much it faces the camera: 1 in the middle, 0 at the
 * horizon, below 0 behind it.
 */
export function project(place: Coordinates, view: View, size: Size): Point & { facing: number } {
  const [lat, center] = [place.latitude * RADIANS, cameraLatitude(view) * RADIANS];
  const turn = (place.longitude - view.longitude) * RADIANS;
  const right = Math.cos(lat) * Math.sin(turn);
  const up = Math.cos(center) * Math.sin(lat) - Math.sin(center) * Math.cos(lat) * Math.cos(turn);
  const towards =
    Math.sin(center) * Math.sin(lat) + Math.cos(center) * Math.cos(lat) * Math.cos(turn);
  const scale = focalLength(size) / (view.distance - towards);
  const horizon = 1 / view.distance;
  return {
    x: size.width / 2 + right * scale,
    y: size.height - up * scale,
    facing: (towards - horizon) / (1 - horizon),
  };
}

/** Turns the globe so that the ground follows the finger. */
export function drag(view: View, move: Point, size: Size): View {
  const degrees = degreesPerPixel(view.distance, size);
  const tilt = tiltOf(view.distance);
  // Upwards the ground leans away, and a pixel covers more of it.
  const lean = Math.cos(tilt) - Math.sin(tilt) ** 2 / (view.distance - Math.cos(tilt));
  // Far north a degree of longitude is short; at the pole itself the globe would spin.
  const shrink = Math.max(Math.cos(view.latitude * RADIANS), 0.3);
  return {
    ...view,
    latitude: clamp(
      view.latitude + (move.y * degrees) / lean,
      tilt / RADIANS - MAX_LATITUDE,
      MAX_LATITUDE,
    ),
    longitude: shortestTurn(view.longitude - (move.x * degrees) / shrink),
  };
}

/** Changes the height above the ground by a factor; below 1 the globe comes closer. */
export const zoom = (view: View, factor: number): View => ({
  ...view,
  distance: clamp(1 + (view.distance - 1) * factor, MIN_DISTANCE, MAX_DISTANCE),
});
