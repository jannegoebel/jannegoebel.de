/** What a mail can be about; each kind has its form to ask for a new one. */
export const LINK_KINDS = ["magic", "reset", "verify"] as const;
export type LinkKind = (typeof LINK_KINDS)[number];

export function linkKind(value: unknown): LinkKind | undefined {
  return LINK_KINDS.includes(value as LinkKind) ? (value as LinkKind) : undefined;
}

/**
 * The token from a link in a mail. It stands in the fragment, so no server log sees it, and goes
 * from the address bar at once, so it is not kept in the history or shown on screen.
 */
export function takeTokenFromAddress(): string | null {
  const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
  if (window.location.hash) {
    const { pathname, search } = window.location;
    window.history.replaceState(window.history.state, "", `${pathname}${search}`);
  }
  return token || null;
}

/**
 * The address a verification link was made for. The token is a signed JWT whose payload anyone may
 * read; the API checks the signature, the dashboard only needs the address for signing in after.
 */
export function emailInVerificationToken(token: string): string | null {
  try {
    const payload = token.split(".")[1] ?? "";
    const json = atob(payload.replaceAll("-", "+").replaceAll("_", "/"));
    const { email } = JSON.parse(json) as { email?: unknown };
    return typeof email === "string" ? email : null;
  } catch {
    return null;
  }
}

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** Carried from page to page within a flow, e.g. to send a mail again; never in the URL. */
    email?: string;
  }
}
