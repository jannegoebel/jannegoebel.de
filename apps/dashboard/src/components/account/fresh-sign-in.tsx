import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { listMySessionsOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { FreshSignInDialog } from "./fresh-sign-in-dialog.tsx";

/** Changes to signing in need a sign-in younger than this; the API checks it, too. */
const FRESH_MS = 60 * 60 * 1000;

/**
 * Guards a sensitive change. `guard(open)` runs `open` if the sign-in is fresh enough, and otherwise
 * asks to sign in again first, before anything is typed that would be lost (design system:
 * FreshSignIn). `stale()` does the same when the API answers `session_not_fresh` after all.
 */
export function useFreshSignIn() {
  const sessions = useQuery({ ...listMySessionsOptions(), select: (result) => result.data });
  const [asking, setAsking] = useState(false);
  const signedInAt = sessions.data?.find(({ current }) => current)?.signedInAt;
  const fresh = signedInAt !== undefined && Date.now() - Date.parse(signedInAt) < FRESH_MS;

  return {
    guard: (open: () => void) => (fresh ? open() : setAsking(true)),
    stale: () => setAsking(true),
    dialog: <FreshSignInDialog open={asking} onOpenChange={setAsking} />,
  };
}
