/**
 * The search of the sign-in pages: where to go once signed in, checked again before it is used.
 * A plain function, because a schema library would end up in the first chunk with the routes.
 */
export function returnToSearch(search: Record<string, unknown>): { returnTo?: string } {
  return typeof search.returnTo === "string" ? { returnTo: search.returnTo } : {};
}

/** The sign-in page's search: also why the way back from Google ended there, if it did. */
export function signInSearch(search: Record<string, unknown>): {
  returnTo?: string;
  error?: string;
} {
  return {
    ...returnToSearch(search),
    ...(typeof search.error === "string" && { error: search.error }),
  };
}

/**
 * Where to go after signing in. Only a path of the dashboard itself: a link to the sign-in page
 * must not send anyone on to another site.
 */
export function safeReturnTo(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || /^\/[/\\]/.test(value)) return "/";
  const url = new URL(value, window.location.origin);
  if (url.origin !== window.location.origin) return "/";
  return `${url.pathname}${url.search}${url.hash}`;
}
