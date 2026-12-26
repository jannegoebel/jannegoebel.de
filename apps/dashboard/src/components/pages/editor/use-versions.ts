import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  getVersionOptions,
  listVersionsOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";

/** The published versions of a page, newest first; another tab may have published one meanwhile. */
export function useVersions(pageId: string) {
  return useQuery({
    ...listVersionsOptions({ path: { id: pageId } }),
    select: (result) => result.data,
    staleTime: 0,
  });
}

/** The version to look at; what it holds never changes. */
export function useVersion(pageId: string, versionId: string | null) {
  return useQuery({
    ...getVersionOptions({ path: { id: pageId, versionId: versionId ?? "" } }),
    enabled: versionId !== null,
    select: (result) => result.data,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

/** Why there is nothing to show; without network a query waits instead of failing. */
export function failureOf(query: UseQueryResult<unknown, unknown>): string | null {
  if (query.data !== undefined) return null;
  if (query.error) return errorCode(query.error);
  return query.fetchStatus === "paused" ? "network_error" : null;
}
