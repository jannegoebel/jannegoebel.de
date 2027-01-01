import { useRef } from "react";
import type { QuizTexts } from "./Quiz.tsx";
import { ShowButton } from "./Show.tsx";

/**
 * Quitting, which asks first (design system: QuizNotices). Escape and a click beside the question
 * play on; the focus is on that button, too.
 */
export function QuizQuit({
  isOff,
  onQuit,
  t,
  className,
}: {
  /** Once an answer is locked in, one can no longer get out of it. */
  isOff: boolean;
  onQuit: () => void;
  t: QuizTexts;
  className: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stay = () => dialog.current!.close();

  return (
    <>
      <button
        type="button"
        aria-disabled={isOff}
        onClick={() => !isOff && dialog.current!.showModal()}
        className={className}
      >
        {t.quit}
      </button>
      <dialog
        ref={dialog}
        role="alertdialog"
        aria-labelledby="quit"
        onClick={(event) => event.target === event.currentTarget && stay()}
        className="fixed inset-0 m-0 size-full max-h-none max-w-none bg-tile p-4 text-foreground backdrop-blur-sm backdrop:bg-transparent open:grid open:place-items-center"
      >
        <div className="flex w-full max-w-md flex-col items-center gap-4 bg-background p-4">
          <h2 id="quit" className="text-xl/7 font-bold">
            {t.quitQuestion}
          </h2>
          <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(11rem,1fr))] gap-2">
            <ShowButton onClick={stay} className="px-2!">
              {t.stay}
            </ShowButton>
            <ShowButton tone="orange" onClick={onQuit} className="px-2!">
              {t.quit}
            </ShowButton>
          </div>
        </div>
      </dialog>
    </>
  );
}
