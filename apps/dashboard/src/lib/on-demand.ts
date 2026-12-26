import { useEffect, useState } from "react";

/**
 * Code that loads when something first shows it, as with React's `lazy`. But when it does not come,
 * without network or because a deploy has replaced the file, that is an answer and no error: only
 * this part is missing, not the page around it with everything typed there.
 */
export function onDemand<Code>(load: () => Promise<Code>) {
  let loaded: Code | null = null;
  return function useCode(): { code: Code | null; failed: boolean; retry: () => void } {
    const [state, setState] = useState({ code: loaded, failed: false });
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
      if (state.code !== null) return;
      let gone = false;
      load().then(
        (code) => {
          loaded = code;
          if (!gone) setState({ code, failed: false });
        },
        () => {
          if (!gone) setState({ code: null, failed: true });
        },
      );
      return () => {
        gone = true;
      };
      // Once, and again when asked to.
    }, [attempt]);

    const retry = () => {
      setState({ code: null, failed: false });
      setAttempt((count) => count + 1);
    };
    return { ...state, retry };
  };
}
