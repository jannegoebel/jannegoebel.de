import type { APIRoute } from "astro";

/**
 * Container probe: this server answers. It does not ask the API, whose outage would otherwise
 * restart a website that still works; the API has its own probe.
 */
export const GET: APIRoute = () =>
  Response.json(
    { ok: true, message: "healthy", data: null },
    { headers: { "Cache-Control": "no-store" } },
  );
