// What the editors of pages and templates have in common.

/** Touch height below md, as every control of the design system. */
export const BAR_BUTTON = "h-control-touch md:h-control-sm";
export const BAR_ICON = "size-control-touch md:size-control-sm";

/** From md on, the tabs' pane with the preview beside it. */
export const EDITOR_GRID =
  "grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[var(--spacing-editor-pane)_minmax(0,1fr)] 4xl:grid-cols-[36rem_minmax(0,1fr)]";
export const PREVIEW_PANE =
  "row-start-2 min-h-0 min-w-0 md:col-start-2 md:row-span-2 md:row-start-1";
