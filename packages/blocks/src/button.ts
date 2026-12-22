/**
 * The design system's button (`.jg-btn`): transparent, accent fill and bold label on hover, bold
 * when it is the current page. Labels set no weight of their own, so they inherit the bold, and
 * buttons inherit the lowercase, which browsers do not pass to form controls by default.
 */
export const BUTTON =
  "inline-flex h-fit shrink-0 cursor-pointer items-center gap-1.5 p-1 [text-transform:inherit] hover:bg-accent hover:font-bold hover:text-on-accent aria-[current=page]:font-bold md:p-0.5";

/** The filled one (`.jg-btn--accent`): at most one per page, for what the page is about. */
export const BUTTON_ACCENT =
  "inline-flex h-fit shrink-0 cursor-pointer items-center gap-1.5 bg-accent px-4 py-2 font-bold text-on-accent [text-transform:inherit] hover:bg-foreground hover:text-background";

/** Icon-only buttons (`.jg-btn--icon`): 24px icons. */
export const BUTTON_ICON = `${BUTTON} [&_svg]:size-6`;

/** Label sizes: 16px, and 14px for small buttons (footer) and the navigation below md. */
export const LABEL = "text-base/6";
export const LABEL_SM = "text-sm/5";
