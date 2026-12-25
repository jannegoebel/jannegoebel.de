import type { APIRoute } from "astro";
import { WEBSITE_PURGE_SECRET } from "astro:env/server";
import { apiCache } from "../lib/api/client.ts";
import { isSignedPurge } from "../lib/purge.ts";

/** Called by the API's worker after content changed: every page asks the API again. */
export const POST: APIRoute = ({ request }) => {
  if (!isSignedPurge(request.headers, WEBSITE_PURGE_SECRET)) {
    return Response.json(
      { ok: false, message: "purge_signature_invalid", data: null },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  apiCache.purge();
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
};
