import { CanvasTexture, SRGBColorSpace } from "three";

/** The side of a marker's picture in CSS pixels, with room for the ring of the chosen one. */
export const MARKER_BOX = 48;

export type MarkerState = "idle" | "hover" | "chosen";
const RADIUS = { idle: 8, hover: 10, chosen: 11 };
/** A group is larger, for its number. */
const GROUP_EXTRA = 5;

/** Draws a marker: a dot for one place, with the number inside for several. */
export function drawMarker(count: number, state: MarkerState, pixelRatio: number): CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = MARKER_BOX * pixelRatio;
  const context = canvas.getContext("2d")!;
  context.scale(pixelRatio, pixelRatio);
  const middle = MARKER_BOX / 2;
  const radius = RADIUS[state] + (count > 1 ? GROUP_EXTRA : 0);
  const styles = getComputedStyle(document.documentElement);

  const circle = (size: number, color: string) => {
    context.beginPath();
    context.arc(middle, middle, size, 0, 2 * Math.PI);
    context.fillStyle = color;
    context.fill();
  };
  // Black and white rings: one of them stands out on snow, the other on the sea.
  circle(radius + (state === "chosen" ? 5 : 3), "#000000");
  circle(radius + (state === "chosen" ? 4 : 2), "#ffffff");
  circle(radius, styles.getPropertyValue("--accent"));
  if (count > 1) {
    context.font = `700 14px ${styles.getPropertyValue("--font-mono")}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = styles.getPropertyValue("--on-accent");
    context.fillText(String(count), middle, middle + 1);
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
