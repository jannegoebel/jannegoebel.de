import { pageContentSchema } from "@jg/blocks/schema";
import { missingFields } from "@jg/content";
import type {
  MissingField,
  PageContent,
  PropertyDefinition,
} from "@/lib/api/internal/types.gen.ts";

/**
 * What keeps the draft from being published, as the API would say it after saving: the same check
 * from `@jg/content`, run on the fields as they are. Paths have no language (`meta.teaser`).
 */
export function findMissing(
  kind: "singleton" | "subpage",
  definitions: PropertyDefinition[],
  content: PageContent,
): MissingField[] {
  return missingFields(pageContentSchema(kind, definitions), content).map((field) => ({
    ...field,
    path: field.path.join("."),
  }));
}
