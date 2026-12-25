import { defineErrors } from "../../errors/app-error.ts";

export const CollectionError = defineErrors({
  collection_not_found: 404,
  previous_slug_not_found: 404,
  /** A multiton with subpages; they go first. */
  collection_not_empty: 409,
  collection_key_taken: 409,
  /** In a language, by a collection, a module tab or the website; the issue names the language. */
  slug_taken: 409,
  /** Description, properties and list settings belong to multitons. */
  collection_not_multiton: 409,
  /** A property's type never changes once it exists. */
  property_type_changed: 409,
  /** Settings apply at once, so they need both languages; issues name the fields. */
  collection_incomplete: 422,
  /** List settings that name a property that is missing or of the wrong type. */
  list_settings_invalid: 422,
});
