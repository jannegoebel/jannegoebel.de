/** A place on the earth in degrees, north and east positive. */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

/** What the camera looks at: a point on the earth, from a distance to its centre in earth radii. */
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

/** The field of view across the shorter side, so the globe fits a phone and a wide screen. */
const FIELD_OF_VIEW = 30;
/** The whole globe with a little air around it. */
export const MAX_DISTANCE = 4.2;
/** Closer, the texture only gets blurry. */
export const MIN_DISTANCE = 1.6;
/** Short of the poles, where east and west lose their meaning. */
const MAX_LATITUDE = 85;

const RADIANS = Math.PI / 180;
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/** Pixels per earth radius, one earth radius in front of the camera. */
export const focalLength = ({ width, height }: Size) =>
  Math.min(width, height) / (2 * Math.tan((FIELD_OF_VIEW / 2) * RADIANS));

/** The camera's vertical field of view in degrees, as three.js wants it. */
export const verticalFieldOfView = (size: Size) =>
  (2 * Math.atan(size.height / (2 * focalLength(size)))) / RADIANS;

/** Degrees on the earth below one pixel in the middle of the stage. */
export const degreesPerPixel = (distance: number, size: Size) =>
  (distance - 1) / focalLength(size) / RADIANS;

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
  const [lat, center] = [place.latitude * RADIANS, view.latitude * RADIANS];
  const turn = (place.longitude - view.longitude) * RADIANS;
  const right = Math.cos(lat) * Math.sin(turn);
  const up = Math.cos(center) * Math.sin(lat) - Math.sin(center) * Math.cos(lat) * Math.cos(turn);
  const towards =
    Math.sin(center) * Math.sin(lat) + Math.cos(center) * Math.cos(lat) * Math.cos(turn);
  const scale = focalLength(size) / (view.distance - towards);
  const horizon = 1 / view.distance;
  return {
    x: size.width / 2 + right * scale,
    y: size.height / 2 - up * scale,
    facing: (towards - horizon) / (1 - horizon),
  };
}

/** Turns the globe so that the ground follows the finger. */
export function drag(view: View, move: Point, size: Size): View {
  const degrees = degreesPerPixel(view.distance, size);
  // Far north a degree of longitude is short; at the pole itself the globe would spin.
  const shrink = Math.max(Math.cos(view.latitude * RADIANS), 0.3);
  return {
    ...view,
    latitude: clamp(view.latitude + move.y * degrees, -MAX_LATITUDE, MAX_LATITUDE),
    longitude: shortestTurn(view.longitude - (move.x * degrees) / shrink),
  };
}

/** Changes the height above the ground by a factor; below 1 the globe comes closer. */
export const zoom = (view: View, factor: number): View => ({
  ...view,
  distance: clamp(1 + (view.distance - 1) * factor, MIN_DISTANCE, MAX_DISTANCE),
});

/** The widths of the earth texture in `src/assets/earth`. */
export type TextureWidth = 2048 | 4096;

/** The small texture as long as it is stretched to at most half its size again. */
export function textureWidthFor(distance: number, size: Size, pixelRatio: number): TextureWidth {
  const needed = (360 / degreesPerPixel(distance, size)) * pixelRatio;
  return needed > 2048 * 1.5 ? 4096 : 2048;
}
