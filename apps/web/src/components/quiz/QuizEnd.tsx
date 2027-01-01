import type { Language } from "@jg/content";
import { QUIZ_LEVELS, type QuizGame, type QuizRound } from "@jg/content/quiz";
import { RotateCcw, RotateCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BUTTON, LABEL } from "../../lib/button.ts";
import { roundUrl } from "../../lib/quiz.ts";
import type { QuizTexts } from "./Quiz.tsx";
import { LevelBox, ShowButton } from "./Show.tsx";

/** A new round, or null if there are no longer enough questions. Throws without a connection. */
async function fetchRound(language: Language, last: QuizRound): Promise<QuizRound | null> {
  const response = await fetch(roundUrl(language, last));
  if (!response.ok) throw new Error(`round_unavailable ${response.status}`);
  return (await response.json()).data.round;
}

/**
 * The end as in v2 (design system: PageQuizEnd, QuizNotices): the level reached and a button for
 * another round, without loading the page anew.
 */
export function QuizEnd({
  game,
  language,
  onRound,
  t,
}: {
  game: Extract<QuizGame, { stage: "over" }>;
  language: Language;
  onRound: (round: QuizRound) => void;
  t: QuizTexts;
}) {
  const [state, setState] = useState<"idle" | "loading" | "failed" | "retrying" | "empty">("idle");
  const box = useRef<HTMLHeadingElement & HTMLButtonElement>(null);
  const notice = useRef<HTMLHeadingElement & HTMLParagraphElement>(null);
  const isLoading = state === "loading" || state === "retrying";

  useEffect(() => box.current!.focus({ preventScroll: true }), []);
  useEffect(() => {
    // The button that had the focus is gone.
    if (state === "failed" || state === "empty") notice.current!.focus();
  }, [state]);

  async function restart() {
    if (isLoading) return;
    setState(state === "failed" ? "retrying" : "loading");
    try {
      const round = await fetchRound(language, game.round);
      if (round) onRound(round);
      else setState("empty");
    } catch {
      setState("failed");
    }
  }

  if (state === "empty") {
    return (
      <p ref={notice} tabIndex={-1} className="relative outline-none">
        {t.empty}
      </p>
    );
  }
  if (state === "failed" || state === "retrying") {
    return (
      <div className="relative flex flex-col items-center gap-4 text-center">
        <h2 ref={notice} tabIndex={-1} className="text-3xl text-destructive outline-none">
          {t.unavailable}
        </h2>
        <button type="button" aria-disabled={isLoading} onClick={restart} className={BUTTON}>
          <span className={LABEL}>{t.reload}</span>
          <RotateCw aria-hidden className="size-4" />
        </button>
      </div>
    );
  }
  return (
    <div className="relative flex w-full flex-col items-center gap-4">
      <LevelBox ref={box} text={t.level} level={game.level} />
      <ShowButton isOff={isLoading} onClick={restart} className="aria-disabled:opacity-50">
        <RotateCcw aria-hidden />
        {game.level === QUIZ_LEVELS ? t.restart : t.retry}
      </ShowButton>
    </div>
  );
}
