import { useQuery } from "@tanstack/react-query";
import {
  getNavigationOptions,
  listCollectionsOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Collection } from "@/lib/api/internal/types.gen.ts";

/**
 * Every collection in the order of the navigation, so sidebar and contents list it as the website
 * does; one the navigation does not know yet comes last.
 */
export function useCollections() {
  const collections = useQuery({ ...listCollectionsOptions(), select: (result) => result.data });
  const navigation = useQuery({ ...getNavigationOptions(), select: (result) => result.data });
  const order = new Map(
    (navigation.data?.entries ?? [])
      .flatMap((entry) => (entry.kind === "collection" ? [entry.id] : []))
      .map((id, index) => [id, index]),
  );
  const position = (collection: Collection) => order.get(collection.id) ?? Infinity;
  const data = collections.data?.toSorted((a, b) => position(a) - position(b));
  return { ...collections, data };
}
