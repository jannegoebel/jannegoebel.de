import type { APIRoute } from "astro";
import { WEBSITE_URL } from "astro:env/server";
import { robotsTxt } from "../lib/seo.ts";

/** Everything but the draft mode and the development pages; errors keep out with `noindex`. */
export const GET: APIRoute = () =>
  new Response(robotsTxt(WEBSITE_URL), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
