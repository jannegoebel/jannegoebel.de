import type { APIRoute } from "astro";
import { WEBSITE_URL } from "astro:env/server";
import { PREVIEW_COOKIE, previewCookie, previewTarget } from "../lib/preview.ts";

/**
 * The door of the draft mode, as "Im Web ansehen" in the dashboard opens it: the token goes into
 * a cookie, and the browser on to the path without it, so it is in no address bar or history.
 * Whether the token is valid, `resolve` says on the next page.
 */
export const GET: APIRoute = ({ url, cookies, redirect }) => {
  const token = url.searchParams.get("token");
  if (token) cookies.set(PREVIEW_COOKIE, token, previewCookie(WEBSITE_URL));
  const response = redirect(previewTarget(url.searchParams.get("path")), 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
};
