/**
 * The renderers: pure React components without fetching or Astro APIs, rendered by the website on
 * the server and by the dashboard's preview (phase 4) in its iframe. They get a resolved page.
 */
export { Blocks } from "./blocks.tsx";
export { LegalView } from "./legal/render.tsx";
export { LinkButton } from "./link-button/render.tsx";
export { PageView, type ShownPage } from "./page/render.tsx";
export { PropertyValue, SIGNAL_DOT } from "./property/render.tsx";
