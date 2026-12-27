// What the editors of pages, templates and legal texts have in common.

/** The versions are open, with one to look at or with the draft; null while they are not. */
export type OpenVersions = { id: string | null } | null;

/** Touch height below md, as every control of the design system. */
export const BAR_BUTTON = "h-control-touch md:h-control-sm";
export const BAR_ICON = "size-control-touch md:size-control-sm";

/** From md on, the tabs' pane with the preview beside it. */
export const EDITOR_GRID =
  "grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[var(--spacing-editor-pane)_minmax(0,1fr)] 4xl:grid-cols-[36rem_minmax(0,1fr)]";
export const PREVIEW_PANE =
  "row-start-2 min-h-0 min-w-0 md:col-start-2 md:row-span-2 md:row-start-1";
