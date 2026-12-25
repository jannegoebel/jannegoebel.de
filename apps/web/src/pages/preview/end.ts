import type { APIRoute } from "astro";
import { PREVIEW_COOKIE, previewTarget } from "../../lib/preview.ts";

/** "Beenden" of the draft banner: the cookie goes, the same page shows what is published. */
export const GET: APIRoute = ({ url, cookies, redirect }) => {
  cookies.delete(PREVIEW_COOKIE, { path: "/" });
  const response = redirect(previewTarget(url.searchParams.get("path")), 303);
  response.headers.set("Cache-Control", "no-store");
  return response;
};
