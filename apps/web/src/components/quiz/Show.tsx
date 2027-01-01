import type { ComponentProps, Ref } from "react";
import { fill } from "../../i18n/fill.ts";

/** A colour of the show; blue without one. */
export type Tone = "orange" | "green" | "red" | "grey";

/**
 * A button of the quiz. `isOff` leaves it focusable, so the focus is not lost when a click turns
 * it off; whoever handles the click has to ignore it.
 */
export function ShowButton({
  tone,
  isOff = false,
  className = "",
  ...props
}: ComponentProps<"button"> & { tone?: Tone; isOff?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      data-tone={tone}
      data-lights={isOff ? undefined : ""}
      aria-disabled={isOff}
      className={`quiz-show inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 px-8 [text-transform:inherit] aria-disabled:cursor-default [&_svg]:size-4 ${className}`}
    />
  );
}

const LEVEL =
  "quiz-show relative w-full max-w-[80ch] animate-[quiz-fade_0.3s_ease-out] p-4 text-center text-3xl/9 normal-case motion-reduce:animate-none";

/** The level in its orange box: before a question a button that skips the wait, at the end a title. */
export function LevelBox({
  text,
  level,
  onSkip,
  ref,
}: {
  /** With `{level}`. */
  text: string;
  level: number;
  onSkip?: () => void;
  ref: Ref<HTMLHeadingElement & HTMLButtonElement>;
}) {
  const label = fill(text, { level });
  if (!onSkip) {
    return (
      <h2 ref={ref} tabIndex={-1} data-tone="orange" className={`${LEVEL} outline-none`}>
        {label}
      </h2>
    );
  }
  return (
    <button
      ref={ref}
      type="button"
      data-tone="orange"
      data-lights
      onClick={onSkip}
      className={`${LEVEL} cursor-pointer`}
    >
      {label}
    </button>
  );
}
