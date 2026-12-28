import { type Group, MIN_FACING } from "../../lib/globe/groups.ts";
import { project, type Size, type View } from "../../lib/globe/view.ts";

/** One pulse, and how far each marker is ahead of the one before it, in seconds. */
const PULSE = 2.4;
const AHEAD = 0.7;

export interface Marks {
  chosen: string | null;
  hovered: string | null;
}

/**
 * The markers as HTML above the canvas (`globe.css`), so their pulse never redraws the globe. They
 * take no pointer: the globe itself finds the one closest to a tap.
 */
export function createMarkers(stage: HTMLElement) {
  const layer = document.createElement("div");
  layer.className = "pointer-events-none absolute inset-0 overflow-hidden";
  layer.ariaHidden = "true";
  // Places beside the stage are cut on purpose, says this to the check for overflow.
  layer.dataset.scrollX = "";
  stage.append(layer);
  let shown: { group: Group; element: HTMLElement }[] = [];

  function elementOf({ ids }: Group, index: number): HTMLElement {
    const element = document.createElement("span");
    element.className = "globe-marker";
    element.dataset.places = ids.join(" ");
    element.style.setProperty("--delay", `-${((index * AHEAD) % PULSE).toFixed(1)}s`);
    const dot = document.createElement("span");
    if (ids.length > 1) {
      element.dataset.group = "";
      dot.textContent = String(ids.length);
    }
    element.append(dot);
    return element;
  }

  return {
    /** Other groups than before. */
    set(groups: Group[]) {
      shown = groups.map((group, index) => ({ group, element: elementOf(group, index) }));
      layer.replaceChildren(...shown.map(({ element }) => element));
    },
    /** Moves every marker to where its place is now; behind the horizon it fades out. */
    place(view: View, size: Size, { chosen, hovered }: Marks) {
      for (const { group, element } of shown) {
        const { x, y, facing } = project(group.center, view, size);
        element.hidden = facing < MIN_FACING;
        element.style.opacity = String(Math.min(1, (facing - MIN_FACING) / 0.1));
        element.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
        element.toggleAttribute("data-chosen", chosen !== null && group.ids.includes(chosen));
        element.toggleAttribute("data-hover", hovered !== null && group.ids.includes(hovered));
      }
    },
    remove: () => layer.remove(),
  };
}
