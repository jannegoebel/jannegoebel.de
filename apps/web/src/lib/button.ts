/**
 * The design system's button (`.jg-btn`): transparent, accent fill and bold label on hover, bold
 * when it is the current page. Labels set no weight of their own, so they inherit the bold, and
 * buttons inherit the lowercase, which browsers do not pass to form controls by default.
 */
export const BUTTON =
  "inline-flex h-fit shrink-0 cursor-pointer items-center gap-1.5 p-1 [text-transform:inherit] hover:bg-accent hover:font-bold hover:text-on-accent aria-[current=page]:font-bold md:p-0.5";

/** Label sizes: 16px, and 14px for small buttons (footer) and the navigation below md. */
export const LABEL = "text-base/6";
export const LABEL_SM = "text-sm/5";
