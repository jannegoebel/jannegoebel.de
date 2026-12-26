import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";
import { errorCode } from "@/lib/api/api-error.ts";

/** Queries are retried this often after the first failure; mutations never are. */
export const MAX_QUERY_RETRIES = 2;

/** The HTTP status an error carries, if any. The API client's `ApiError` (slice D5) has one. */
function statusOf(error: unknown): number | undefined {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : undefined;
}

/**
 * A failed read is worth repeating when the network or the server failed. A 4xx is the request's
 * own fault (validation, permissions, not found) and fails the same way again.
 */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  const status = statusOf(error);
  if (status !== undefined && status >= 400 && status < 500) return false;
  return failureCount < MAX_QUERY_RETRIES;
}

/**
 * `onUnauthorized` runs when any request finds the session gone, e.g. ended on another device:
 * nothing cached belongs to anyone any more.
 */
export function createQueryClient({ onUnauthorized }: { onUnauthorized: () => void }): QueryClient {
  const signedOut = (error: unknown) => {
    if (errorCode(error) === "unauthorized") onUnauthorized();
  };
  return new QueryClient({
    queryCache: new QueryCache({ onError: signedOut }),
    mutationCache: new MutationCache({ onError: signedOut }),
    defaultOptions: {
      queries: {
        retry: shouldRetryQuery,
        staleTime: 30_000,
      },
      // Writes are not idempotent: repeating one could, for example, create a record twice.
      // Without network they fail at once; by default they would wait and run much later.
      mutations: { retry: false, networkMode: "always" },
    },
  });
}
