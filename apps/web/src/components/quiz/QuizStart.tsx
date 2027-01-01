import { useEffect, useRef, useState } from "react";
import { QUIZ_TIMES } from "../../lib/quiz.ts";

export interface QuizLogo {
  src: string;
  srcSet: string;
}

const SIZE = "size-80 md:size-[min(40rem,100dvh-8rem)]";
const SIZES = "(min-width: 2560px) 50rem, (min-width: 768px) 40rem, 20rem";

/**
 * The start as in v2 (design system: PageQuizStart): the logo lies grey and blurred behind the
 * text until a pointer or the focus uncovers it. Without hover the text is a button below, which
 * shows the logo for a moment before the game begins. Without JavaScript there is only the logo.
 */
export function QuizStart({
  logo,
  text,
  onStart,
}: {
  logo: QuizLogo;
  text: string;
  onStart: () => void;
}) {
  const [isUncovered, setIsUncovered] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  function start() {
    if (matchMedia("(hover: hover)").matches) return onStart();
    if (isUncovered) return;
    setIsUncovered(true);
    timer.current = setTimeout(onStart, QUIZ_TIMES.logo);
  }

  return (
    <>
      <button
        type="button"
        data-uncovered={isUncovered || undefined}
        onClick={start}
        className="group grid cursor-pointer place-items-center [text-transform:inherit] noscript:hidden"
      >
        <span className="relative block">
          <img
            {...logo}
            sizes={SIZES}
            alt=""
            className={`${SIZE} object-contain grayscale-60 transition-[filter] duration-300 group-data-uncovered:grayscale-0 [@media(hover:hover)]:group-hover:grayscale-0 [@media(hover:hover)]:group-focus-visible:grayscale-0 motion-reduce:transition-none`}
          />
          <span className="absolute inset-0 grid place-items-center backdrop-blur-md transition-[backdrop-filter] duration-300 group-data-uncovered:backdrop-blur-none [@media(hover:hover)]:group-hover:backdrop-blur-none [@media(hover:hover)]:group-focus-visible:backdrop-blur-none motion-reduce:transition-none">
            <span className="quiz-outline text-5xl/none font-bold transition-opacity duration-300 [@media(hover:none)]:hidden [@media(hover:hover)]:group-hover:opacity-0 [@media(hover:hover)]:group-focus-visible:opacity-0 motion-reduce:transition-none">
              {text}
            </span>
          </span>
        </span>
        <span
          data-tone="orange"
          data-lights
          className="quiz-show mt-4 hidden min-h-14 place-items-center px-8 text-xl/7 [@media(hover:none)]:grid"
        >
          {text}
        </span>
      </button>
      <img
        {...logo}
        sizes={SIZES}
        alt=""
        loading="lazy"
        className={`${SIZE} hidden object-contain noscript:block`}
      />
    </>
  );
}
