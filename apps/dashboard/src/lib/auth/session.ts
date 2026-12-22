import type { QueryClient } from "@tanstack/react-query";
import { redirect } from "@tanstack/react-router";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getMeOptions,
  getMeQueryKey,
  getSetupStateOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Me } from "@/lib/api/internal/types.gen.ts";
import { authClient } from "./auth-client.ts";
import { authRequest } from "./auth-errors.ts";

/**
 * Whether this browser has a session. better-auth answers 200 either way, so a signed-out browser
 * logs no failed request, as asking `/me` would.
 */
async function hasSession(): Promise<boolean> {
  return (await authRequest((fetchOptions) => authClient.getSession({ fetchOptions }))) !== null;
}

/** The signed-in User, or null when nobody is. Other failures are thrown, e.g. an API that is down. */
export async function currentUser(queryClient: QueryClient): Promise<Me | null> {
  const cached = queryClient.getQueryData(getMeOptions().queryKey);
  if (!cached && !(await hasSession())) return null;
  try {
    // A stale answer is checked in the background; a 401 then leads to the sign-in page.
    return (await queryClient.ensureQueryData({ ...getMeOptions(), revalidateIfStale: true })).data;
  } catch (error) {
    if (errorCode(error) === "unauthorized") return null;
    throw error;
  }
}

/** Whether the first setup is still to be done; asked fresh, because it ends with the setup. */
export async function setupIsOpen(queryClient: QueryClient): Promise<boolean> {
  return (await queryClient.fetchQuery({ ...getSetupStateOptions(), staleTime: 0 })).data.open;
}

/**
 * For the pages of the app: the User, or a redirect to the setup of a fresh installation, or to
 * the sign-in page and back here afterwards.
 */
export async function requireUser(queryClient: QueryClient, returnTo: string): Promise<Me> {
  const user = await currentUser(queryClient);
  if (user) return user;
  if (await setupIsOpen(queryClient)) throw redirect({ to: "/setup" });
  throw redirect({ to: "/sign-in", search: { returnTo } });
}

/** After signing in or out: who is signed in has changed, and every cached answer with it. */
export async function sessionChanged(queryClient: QueryClient): Promise<void> {
  queryClient.removeQueries({ queryKey: getMeQueryKey() });
  await queryClient.invalidateQueries();
}
