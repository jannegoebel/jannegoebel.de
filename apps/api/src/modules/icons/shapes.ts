/** An element of a Lucide icon: its tag and attributes. */
export type IconNode = [tag: string, attributes: Record<string, string>];

/** Three decimals are more than a grid of 24 needs, and hide what adding floats leaves behind. */
const round = (value: number) => Number(value.toFixed(3));

/** An ellipse as two arcs, from its left edge to the right and back. */
function ellipse(cx: number, cy: number, rx: number, ry: number): string {
  const arc = (width: number) => `a${rx} ${ry} 0 1 0 ${round(width)} 0`;
  return `M${round(cx - rx)} ${cy}${arc(2 * rx)}${arc(-2 * rx)}z`;
}

function rectangle({ x = "0", y = "0", width, height, ...radii }: Record<string, string>): string {
  const [w, h] = [Number(width), Number(height)];
  // One radius stands for both, and none is larger than half a side, as SVG says.
  const rx = Math.min(Number(radii.rx ?? radii.ry ?? 0), w / 2);
  const ry = Math.min(Number(radii.ry ?? radii.rx ?? 0), h / 2);
  const corner = (dx: number, dy: number) => `a${rx} ${ry} 0 0 1 ${dx} ${dy}`;
  return [
    `M${round(Number(x) + rx)} ${y}`,
    `h${round(w - 2 * rx)}`,
    corner(rx, ry),
    `v${round(h - 2 * ry)}`,
    corner(-rx, ry),
    `h${round(2 * rx - w)}`,
    corner(-rx, -ry),
    `v${round(2 * ry - h)}`,
    corner(rx, -ry),
    "z",
  ].join("");
}

const SHAPES: Record<string, (attributes: Record<string, string>) => string> = {
  path: ({ d }) => d!,
  line: ({ x1, y1, x2, y2 }) => `M${x1} ${y1}L${x2} ${y2}`,
  polyline: ({ points }) => `M${points}`,
  polygon: ({ points }) => `M${points}z`,
  // The only elements with a fill are small dots: a stroke in the middle closes what the ring
  // leaves open.
  circle: ({ cx, cy, r, fill }) =>
    ellipse(Number(cx), Number(cy), Number(r), Number(r)) + (fill ? `M${cx} ${cy}h.01` : ""),
  ellipse: ({ cx, cy, rx, ry }) => ellipse(Number(cx), Number(cy), Number(rx), Number(ry)),
  rect: rectangle,
};

/**
 * An element as the `d` of a path, so that an icon is nothing but paths and no markup ever leaves
 * the API.
 */
export function shapeToPath([tag, attributes]: IconNode): string {
  const shape = SHAPES[tag];
  if (!shape) throw new Error(`Unknown element in an icon: ${tag}`);
  return shape(attributes);
}
