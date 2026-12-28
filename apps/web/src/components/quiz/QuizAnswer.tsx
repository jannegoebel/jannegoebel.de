import { Check, X } from "lucide-react";
import type { RoundQuestion } from "@jg/content/quiz";
import { letterOf } from "../../lib/quiz.ts";
import type { QuizTexts } from "./Quiz.tsx";
import type { Playing } from "./QuizLevel.tsx";
import type { Tone } from "./Show.tsx";

/**
 * An answer (design system: QuizAnswer): a radio button over the whole surface, with the
 * percents of the audience at its end. Right and wrong have a sign, not only a colour.
 */
export function QuizAnswer({
  game,
  index,
  answer,
  onChoose,
  t,
}: {
  game: Playing;
  index: number;
  answer: RoundQuestion["answers"][number];
  onChoose: () => void;
  t: QuizTexts;
}) {
  const { stage, chosen, hints } = game;
  const isChosen = chosen === index;
  const isStruck = hints.struck.includes(index);
  const isRight = stage === "revealed" && answer.right;
  const isWrong = stage === "revealed" && isChosen && !answer.right;
  const share = hints.audience?.[index] ?? null;

  let tone: Tone | undefined;
  if (isRight) tone = "green";
  else if (isWrong) tone = "red";
  else if (isStruck) tone = "grey";
  else if (isChosen) tone = "orange";
  const isPulsing = isRight || (isChosen && stage === "locked");
  const isOpen = stage === "question" && !isStruck;

  return (
    <label
      data-tone={tone}
      data-lights={isOpen ? "" : undefined}
      className={`quiz-show group relative grid min-h-12 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 px-5 py-1.5 text-base/6 normal-case has-focus-visible:outline-2 has-focus-visible:outline-offset-3 has-focus-visible:outline-foreground ${isOpen ? "cursor-pointer" : ""} ${tone === "grey" ? "opacity-60" : ""} ${isPulsing ? "animate-[quiz-pulse_1s_ease-in-out_infinite_alternate] motion-reduce:animate-none" : ""}`}
    >
      <input
        type="radio"
        name="answer"
        value={index}
        checked={isChosen}
        disabled={!isOpen}
        onChange={onChoose}
        className="sr-only"
      />
      <span className={tone ? "" : "text-[#ffb02e] group-hover:text-inherit"}>
        {letterOf(index)}:
      </span>
      <span className="wrap-anywhere hyphens-auto">{answer.text}</span>
      <span className="inline-flex items-center gap-1.5 whitespace-nowrap [&_svg]:size-5">
        {isRight && (
          <>
            <Check aria-hidden />
            <span className="sr-only">{t.right}</span>
          </>
        )}
        {isWrong && (
          <>
            <X aria-hidden />
            <span className="sr-only">{t.wrong}</span>
          </>
        )}
        {/* Last, so the numbers stay below each other whatever else is there. */}
        {share !== null && (
          <span>
            <span className="sr-only">{t.audience}</span> {share} %
          </span>
        )}
      </span>
    </label>
  );
}
