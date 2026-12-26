import { useQuery } from "@tanstack/react-query";
import { selectData } from "@/lib/api/client.ts";
import { searchIconsOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";

/** The icons contacts usually need, which the picker shows without a search. */
export function useSuggestedIcons() {
  return useQuery({
    ...searchIconsOptions(),
    select: selectData,
    staleTime: Number.POSITIVE_INFINITY,
  });
}
