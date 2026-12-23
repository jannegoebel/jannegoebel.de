import { defineErrors } from "../../errors/app-error.ts";

export const PageError = defineErrors({
  page_not_found: 404,
  version_not_found: 404,
  template_not_found: 404,
  previous_slug_not_found: 404,
  /** Saved meanwhile, e.g. in another tab: reload, the draft here is not saved. */
  page_conflict: 409,
  /** Discard and unpublish need a published state. */
  page_not_published: 409,
  /** A singleton is never unpublished or deleted on its own; its collection is. */
  page_is_singleton: 409,
  /** A slug another subpage of the collection has; the issue names the language. */
  slug_taken: 409,
  /** The order misses a subpage or names one twice: reload and sort again. */
  pages_outdated: 409,
  /** Templates and new subpages belong to multitons. */
  collection_not_multiton: 409,
  /** A translation or a required field is missing; issues name them. */
  page_incomplete: 422,
  /** A property block or value names a property the collection does not have. */
  property_not_found: 422,
});
