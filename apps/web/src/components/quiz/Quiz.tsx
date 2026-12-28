import type { Language } from "@jg/content";
import { newGame, playQuiz, type QuizJoker, type QuizRound } from "@jg/content/quiz";
import { useReducer } from "react";
import { sparksOf } from "../../lib/quiz.ts";
import "./quiz.css";
import { QuizEnd } from "./QuizEnd.tsx";
import { QuizLevel } from "./QuizLevel.tsx";
import { type QuizLogo, QuizStart } from "./QuizStart.tsx";
import { Sparks } from "./Sparks.tsx";

export type QuizTexts = Record<QuizJoker, string> & {
  play: string;
  /** With `{level}`. */
  level: string;
  safe: string;
  lock: string;
  next: string;
  quit: string;
  quitQuestion: string;
  stay: string;
  retry: string;
  restart: string;
  jokers: string;
  right: string;
  wrong: string;
  /** Without enough questions, and without a connection: texts of the website. */
  empty: string;
  unavailable: string;
  reload: string;
};

/**
 * The quiz show (design system: PageQuizStart to PageQuizEnd). The rules are in
 * `@jg/content/quiz`; here is what one sees of a game, and what lasts how long.
 */
export function Quiz({
  round,
  language,
  logo,
  t,
}: {
  round: QuizRound;
  language: Language;
  logo: QuizLogo;
  t: QuizTexts;
}) {
  const [game, play] = useReducer(playQuiz, round, newGame);
  const sparks = sparksOf(game);

  if (game.stage === "intro") {
    return (
      <div className="grid min-h-full place-items-center">
        <QuizStart logo={logo} text={t.play} onStart={() => play({ type: "start" })} />
      </div>
    );
  }
  const isOver = game.stage === "over";
  return (
    <div
      data-quiz={game.stage}
      className={`absolute inset-x-0 top-0 grid min-h-full gap-2 p-2 lg:p-4 xl:p-8 ${isOver ? "place-items-center" : "grid-cols-[1fr_auto_1fr] grid-rows-[3rem_1fr_auto] lg:grid-cols-[minmax(0,1fr)_16rem] lg:grid-rows-[1fr_auto_auto_auto_1fr] lg:gap-x-8 2xl:grid-cols-[16rem_minmax(0,1fr)_16rem]"}`}
    >
      {sparks > 0 && <Sparks intensity={sparks} />}
      {isOver ? (
        <QuizEnd
          game={game}
          language={language}
          onRound={(next) => play({ type: "restart", round: next })}
          t={t}
        />
      ) : (
        <QuizLevel key={game.level} game={game} play={play} t={t} />
      )}
    </div>
  );
}
