import { useQuery } from "@tanstack/react-query";
import type { LegalPageKey } from "@jg/content/plain";
import { selectData } from "@/lib/api/client.ts";
import {
  getLegalPageVersionOptions,
  listLegalPagesOptions,
  listLegalPageVersionsOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";

/** Imprint and privacy policy with state and date. */
export const useLegalPages = () => useQuery({ ...listLegalPagesOptions(), select: selectData });

/** Which legal texts the website lacks; null if it has both, or while nobody knows. */
export function useUnpublished(): "imprint" | "privacy" | "both" | null {
  const { data } = useLegalPages();
  const missing = data?.filter(({ effectiveDate }) => effectiveDate === null) ?? [];
  return missing.length > 1 ? "both" : (missing[0]?.key ?? null);
}

/** Every version of a legal text, newest first; another tab may have published one meanwhile. */
export function useLegalVersions(key: LegalPageKey, enabled: boolean) {
  return useQuery({
    ...listLegalPageVersionsOptions({ path: { key } }),
    enabled,
    select: selectData,
    staleTime: 0,
  });
}

/** The version to look at; what it holds never changes. */
export function useLegalVersion(key: LegalPageKey, versionId: string | null) {
  return useQuery({
    ...getLegalPageVersionOptions({ path: { key, versionId: versionId ?? "" } }),
    enabled: versionId !== null,
    select: selectData,
    staleTime: Number.POSITIVE_INFINITY,
  });
}
