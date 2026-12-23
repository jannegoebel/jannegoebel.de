import type { APIRoute } from "astro";
import { WEBSITE_PURGE_SECRET } from "astro:env/server";
import { isSignedPurge } from "../lib/purge.ts";

/**
 * Called by the API's worker after content changed. Until the cache arrives (W1) there is nothing
 * to empty; the route exists so the worker's jobs succeed.
 */
export const POST: APIRoute = ({ request }) => {
  if (!isSignedPurge(request.headers, WEBSITE_PURGE_SECRET)) {
    return Response.json(
      { ok: false, message: "purge_signature_invalid", data: null },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
};
