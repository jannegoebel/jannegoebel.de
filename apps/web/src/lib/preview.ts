/** The draft mode, without Astro: its cookie, where it may lead, the time it shows. */
import type { Locale } from "../i18n/routes.ts";

/** Holds the preview token for an hour, as long as the token itself is valid. */
export const PREVIEW_COOKIE = "jg_preview";
const HOUR_S = 60 * 60;

/** Only for this server, never for scripts, sent along on links from elsewhere (the dashboard). */
export function previewCookie(websiteUrl: string) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: new URL(websiteUrl).protocol === "https:",
    path: "/",
    maxAge: HOUR_S,
  };
}

/**
 * Where `/preview` may send the browser: a path of this website. Anything else, another host
 * (`//evil.example`) included, leads home. So do control characters: browsers drop a tab, which
 * makes `/<tab>/evil.example` another host again.
 */
export function previewTarget(path: string | null): string {
  if (!path || !path.startsWith("/") || path.startsWith("//") || /[\\\p{Cc}]/u.test(path))
    return "/";
  return path;
}

const TIME_FORMATS: Record<Locale, Intl.DateTimeFormat> = {
  de: new Intl.DateTimeFormat("de-DE", { timeStyle: "short", timeZone: "Europe/Berlin" }),
  en: new Intl.DateTimeFormat("en-US", { timeStyle: "short", timeZone: "Europe/Berlin" }),
};

/** Until when drafts show, in Berlin: the server renders it, the visitor is in Germany. */
export function previewUntil(expiresAt: string, locale: Locale): string {
  return TIME_FORMATS[locale].format(new Date(expiresAt));
}
