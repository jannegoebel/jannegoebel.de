import type { APIRoute } from "astro";
import { quizQuestions } from "../../lib/api/modules.ts";
import { toLocale } from "../../i18n/routes.ts";
import { roundIn } from "../../lib/quiz.ts";

const NO_STORE = { "Cache-Control": "no-store" };

/**
 * Another round of the quiz: `?lang=de&avoid=<ids of the last one>`. The questions come from the
 * cache, the round is new each time; null if there are too few questions.
 */
export const GET: APIRoute = async ({ url }) => {
  const language = toLocale(url.searchParams.get("lang") ?? undefined);
  const avoid = url.searchParams.get("avoid")?.split(",") ?? [];
  try {
    const round = roundIn(language, await quizQuestions(), Math.random, avoid);
    return Response.json({ ok: true, message: "ok", data: { round } }, { headers: NO_STORE });
  } catch (error) {
    console.error("quiz_unavailable", error instanceof Error ? error.message : error);
    return Response.json(
      { ok: false, message: "quiz_unavailable", data: null },
      { status: 503, headers: { ...NO_STORE, "Retry-After": "60" } },
    );
  }
};
