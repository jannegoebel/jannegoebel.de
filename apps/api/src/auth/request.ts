import { AsyncLocalStorage } from "node:async_hooks";

/** What better-auth's callbacks and hooks need to know about the request they serve. */
export type AuthRequest = {
  client: { ip: string; userAgent?: string };
  /** Whether a requested link went out; the answer to the client is the same either way. */
  mail?: "queued" | "withheld";
  /** Whether the way back from Google linked an account instead of signing in. */
  linked?: boolean;
  /** `Set-Cookie` values of the API's own, set on whatever better-auth answers. */
  cookies: string[];
};

const requests = new AsyncLocalStorage<AuthRequest>();

/** Runs better-auth for one HTTP request. */
export function runAuthRequest<T>(request: AuthRequest, run: () => Promise<T>): Promise<T> {
  return requests.run(request, run);
}

/** The HTTP request better-auth is serving; undefined when the server calls it itself. */
export function currentAuthRequest(): AuthRequest | undefined {
  return requests.getStore();
}
