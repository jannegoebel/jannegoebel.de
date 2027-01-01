import type { InfiniteData } from "@tanstack/react-query";
import { ApiError } from "./api-error.ts";
import { client } from "./internal/client.gen.ts";

/** Points the generated client at the API, sends the session cookie and types every error. */
export function configureApiClient(apiUrl: string): void {
  client.setConfig({ baseUrl: apiUrl, credentials: "include" });
  client.interceptors.error.use((error, response) => ApiError.from(error, response));
}

/**
 * Unwraps the response envelope `{ ok, message, data }` for TanStack Query:
 * `useQuery({ ...getStatusOptions(), select: selectData })`.
 */
export function selectData<Result extends { data: unknown }>(result: Result): Result["data"] {
  return result.data;
}

/**
 * The same for `useInfiniteQuery`, one entry per page. Name the response, because the generated
 * options lose its type: `select: selectPages<ListAuditEventsResponse>`.
 */
export function selectPages<Result extends { data: unknown }>({
  pages,
}: InfiniteData<Result>): Result["data"][] {
  return pages.map((page) => page.data);
}
