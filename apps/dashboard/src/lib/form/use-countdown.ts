import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api/api-error.ts";

/**
 * Seconds left until something may be tried again, e.g. after `rate_limited` with `Retry-After`.
 * `start(seconds)` begins the count; 0 means now.
 */
export function useCountdown(initialSeconds = 0) {
  const [until, setUntil] = useState(() => Date.now() + initialSeconds * 1000);
  const [now, setNow] = useState(() => Date.now());
  const left = Math.max(0, Math.ceil((until - now) / 1000));

  useEffect(() => {
    if (left === 0) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [left]);

  return {
    left,
    start: (seconds: number) => {
      setNow(Date.now());
      setUntil(Date.now() + seconds * 1000);
    },
  };
}

/** Starts the countdown if the API asked to wait; true if it did, so the error needs no text. */
export function waitIfLimited(error: unknown, countdown: { start: (seconds: number) => void }) {
  if (!(error instanceof ApiError) || error.code !== "rate_limited" || !error.retryAfter) {
    return false;
  }
  countdown.start(error.retryAfter);
  return true;
}
