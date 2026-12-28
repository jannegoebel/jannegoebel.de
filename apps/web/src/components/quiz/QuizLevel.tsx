import {
  currentQuestion,
  QUIZ_LEVELS,
  QUIZ_SAFETY_LEVELS,
  type QuizAction,
  type QuizGame,
  type QuizJoker,
} from "@jg/content/quiz";
import { ChevronDown, Phone, UserRound, Users } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { fill } from "../../i18n/fill.ts";
import { BUTTON, LABEL_SM } from "../../lib/button.ts";
import { answerOfKey, jokerNews, letterOf, QUIZ_TIMES, revealNews } from "../../lib/quiz.ts";
import { useIsWide } from "../../lib/use-is-wide.ts";
import type { QuizTexts } from "./Quiz.tsx";
import { QuizAnswer } from "./QuizAnswer.tsx";
import { QuizQuit } from "./QuizQuit.tsx";
import { LevelBox, ShowButton } from "./Show.tsx";

export type Playing = Extract<QuizGame, { stage: "question" | "locked" | "revealed" }>;

const JOKER_SIGNS: Record<QuizJoker, ReactNode> = {
  fifty: "50:50",
  phone: <Phone aria-hidden />,
  audience: <Users aria-hidden />,
  expert: <UserRound aria-hidden />,
};
/** As v2 lines them up. */
const JOKERS: readonly QuizJoker[] = ["fifty", "phone", "audience", "expert"];

const LEVELS = Array.from({ length: QUIZ_LEVELS }, (_, index) => index + 1);
/** Below `lg` a level row, the question and the jokers; from there the last two side by side. */
const COLUMN = "lg:col-span-1 lg:col-start-2 2xl:col-start-3";

/**
 * One level (design system: PageQuizLevel, PageQuizQuestion): its number for a moment, then the
 * question. Mounted anew for each, so nothing of the last one stays.
 */
export function QuizLevel({
  game,
  play,
  t,
}: {
  game: Playing;
  play: (action: QuizAction) => void;
  t: QuizTexts;
}) {
  const [isAnnounced, setIsAnnounced] = useState(false);
  const box = useRef<HTMLHeadingElement & HTMLButtonElement>(null);

  useEffect(() => {
    if (isAnnounced) return;
    box.current!.focus({ preventScroll: true });
    const timer = setTimeout(() => setIsAnnounced(true), QUIZ_TIMES.level);
    return () => clearTimeout(timer);
  }, [isAnnounced]);

  if (isAnnounced) return <Question game={game} play={play} t={t} />;
  return (
    <div className="col-span-full row-span-full grid place-items-center">
      <LevelBox ref={box} text={t.level} level={game.level} onSkip={() => setIsAnnounced(true)} />
    </div>
  );
}

function Question({
  game,
  play,
  t,
}: {
  game: Playing;
  play: (action: QuizAction) => void;
  t: QuizTexts;
}) {
  const { stage, level, used, chosen, hints } = game;
  const { question, answers } = currentQuestion(game);
  const [isToggled, setIsToggled] = useState(false);
  // From `lg` the list always stands beside the question and covers nothing.
  const isWide = useIsWide();
  const isListOpen = isToggled && !isWide;
  const [asked, setAsked] = useState<QuizJoker | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const isChoosing = stage === "question";

  useEffect(() => heading.current!.focus({ preventScroll: true }), []);

  useEffect(() => {
    if (stage !== "locked") return;
    // The answers are off now; the focus waits where "next" appears.
    action.current!.focus({ preventScroll: true });
    const isCalm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(
      () => play({ type: "reveal" }),
      isCalm ? QUIZ_TIMES.calmSuspense : QUIZ_TIMES.suspense,
    );
    return () => clearTimeout(timer);
  }, [stage, play]);

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.querySelector("dialog[open]")) return;
      if (isListOpen) {
        if (event.key !== "Escape") return;
        setIsToggled(false);
        toggle.current!.focus();
        return;
      }
      const answer = answerOfKey(event.key);
      if (answer === null || !isChoosing) return;
      play({ type: "choose", answer });
      form.current!.querySelectorAll<HTMLInputElement>("input")[answer]!.focus();
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, [isChoosing, isListOpen, play]);

  function ask(joker: QuizJoker) {
    if (!isChoosing || used.includes(joker)) return;
    play({ type: "joker", joker, random: Math.random });
    setAsked(joker);
  }

  return (
    <>
      <button
        ref={toggle}
        type="button"
        aria-expanded={isListOpen}
        aria-controls="levels"
        onClick={() => setIsToggled(!isListOpen)}
        className={`${BUTTON} relative col-start-2 row-start-1 min-h-11 self-center text-accent-ink lg:hidden [&_svg]:size-4`}
      >
        <span className="text-2xl/8 font-bold">{fill(t.level, { level })}</span>
        <ChevronDown aria-hidden className={isListOpen ? "rotate-180" : ""} />
      </button>
      <ol
        id="levels"
        className={`${COLUMN} col-span-full row-start-2 flex-col-reverse text-accent-ink max-lg:absolute max-lg:inset-0 max-lg:row-end-3 max-lg:overflow-y-auto lg:relative lg:row-start-3 lg:flex ${isListOpen ? "flex" : "hidden"}`}
      >
        {/* The margin puts them at the top; `justify-end` would, too, but then what does not fit
            cannot be scrolled to. */}
        {LEVELS.map((each) => (
          <li
            key={each}
            aria-current={each === level ? "step" : undefined}
            className={`rounded-full px-4 py-0.5 text-base/6 font-bold whitespace-pre max-lg:first:mb-auto lg:px-3 lg:py-0 ${each === level ? "quiz-bar" : each % 5 === 0 ? "text-foreground" : ""}`}
          >
            {fill(t.level, { level: String(each).padStart(2) })}
            {QUIZ_SAFETY_LEVELS.some((safe) => safe === each) && (
              <span className="sr-only">, {t.safe}</span>
            )}
          </li>
        ))}
      </ol>
      <form
        ref={form}
        onSubmit={(event) => {
          event.preventDefault();
          play({ type: isChoosing ? "lock" : "next" });
        }}
        className={`relative col-span-full row-start-2 flex min-w-0 animate-[quiz-fade_0.3s_ease-out] flex-col gap-2 self-center motion-reduce:animate-none lg:col-span-1 lg:col-start-1 lg:row-span-full 2xl:col-start-2 ${isListOpen ? "max-lg:invisible" : ""}`}
      >
        <h2
          ref={heading}
          id="question"
          tabIndex={-1}
          className="quiz-show px-5 py-3 text-center text-base/6 wrap-anywhere hyphens-auto normal-case outline-none md:text-xl/7"
        >
          {question}
        </h2>
        <fieldset
          aria-labelledby="question"
          className="grid min-w-0 gap-2 md:grid-cols-2 md:gap-x-4"
        >
          {answers.map((answer, index) => (
            <QuizAnswer
              // Their order stays as long as the question does.
              key={index}
              game={game}
              index={index}
              answer={answer}
              onChoose={() => play({ type: "choose", answer: index })}
              t={t}
            />
          ))}
        </fieldset>
        <ShowButton
          ref={action}
          type="submit"
          tone="orange"
          isOff={stage === "locked" || chosen === null}
          className="mt-2 w-full self-center aria-disabled:opacity-50 md:w-auto md:min-w-64"
        >
          {stage === "revealed" ? t.next : t.lock}
        </ShowButton>
        <p aria-live="polite" className="sr-only">
          {asked && jokerNews(game, asked, t)}
          {revealNews(game, t)}
        </p>
      </form>
      <div
        role="group"
        aria-label={t.jokers}
        className={`${COLUMN} relative col-span-full row-start-3 grid grid-cols-4 gap-1 lg:row-start-2`}
      >
        {JOKERS.map((joker) => {
          const isUsed = used.includes(joker);
          // The phone and the expert answer right here, until the next question.
          const said = joker === "phone" || joker === "expert" ? hints[joker] : null;
          const letter = said === null ? null : letterOf(said);
          return (
            <ShowButton
              key={joker}
              tone={isUsed ? "grey" : undefined}
              isOff={isUsed || !isChoosing}
              aria-label={letter ? `${t[joker]}: ${letter}` : t[joker]}
              onClick={() => ask(joker)}
              className={`gap-1.5! px-0! lg:min-h-11 [&_svg]:size-6! [&_svg]:drop-shadow-[0_1px_1px_rgb(0_0_0/0.6)] ${letter ? "[--mid:#5c5c5c]" : isUsed ? "opacity-60" : ""}`}
            >
              {JOKER_SIGNS[joker]}
              {letter && <span className="text-xl/7 normal-case text-[#ffb02e]">{letter}</span>}
            </ShowButton>
          );
        })}
      </div>
      <QuizQuit
        isOff={!isChoosing}
        onQuit={() => play({ type: "quit" })}
        t={t}
        className={`${BUTTON} ${LABEL_SM} ${COLUMN} relative col-start-3 row-start-1 min-h-11 self-center justify-self-end aria-disabled:cursor-default aria-disabled:opacity-40 lg:row-start-4 lg:justify-self-start`}
      />
    </>
  );
}
