import { useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api/api-error.ts";
import {
  getCollectionQueryKey,
  getNavigationQueryKey,
  listCollectionsQueryKey,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection } from "@/lib/api/internal/types.gen.ts";

/**
 * What a collection's settings page does after saving: the answer becomes the collection, and the
 * lists that show it (sidebar, contents, navigation) load again.
 */
export function useCollectionSaved() {
  const queryClient = useQueryClient();
  return (collection: Collection) => {
    queryClient.setQueryData(
      getCollectionQueryKey({ path: { id: collection.id } }),
      (old: object | undefined) => ({ ...old, data: collection }),
    );
    void queryClient.invalidateQueries({ queryKey: listCollectionsQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getNavigationQueryKey() });
  };
}

/** The API's field problems as `path → code`, e.g. `slug.en → slug_taken`. */
export function issuesOf(error: unknown): Map<string, string> {
  return new Map(
    error instanceof ApiError ? error.issues.map(({ path, code }) => [path, code]) : [],
  );
}
