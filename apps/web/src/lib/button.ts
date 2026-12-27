/** The button classes live with the blocks, which use them too. */
export { BUTTON, BUTTON_ACCENT, BUTTON_ICON, LABEL, LABEL_SM } from "@jg/blocks/button";

/**
 * Beside `BUTTON` where a phone shows only the icon: still as high as the buttons with a label
 * (28px), and as wide. `relative` keeps the hidden label inside.
 */
export const ICON_ON_PHONE = "relative max-md:min-h-7 max-md:min-w-7 max-md:justify-center";
