import { useState } from "react";

/**
 * A question about the whole draft, e.g. whether to discard it: nothing is saved while it is open,
 * so the answer works on what is there. `held` is false while a save is still on its way.
 */
export function useHeldQuestion<Question extends string>(autosave: {
  hold: () => Promise<void>;
  release: () => void;
}) {
  const [asking, setAsking] = useState<Question | null>(null);
  const [held, setHeld] = useState(false);
  return {
    asking,
    held,
    ask: (question: Question) => {
      setAsking(question);
      setHeld(false);
      void autosave.hold().then(() => setHeld(true));
    },
    /** The question has its answer. */
    asked: () => {
      setAsking(null);
      autosave.release();
    },
  };
}
