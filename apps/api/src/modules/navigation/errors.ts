import { defineErrors } from "../../errors/app-error.ts";

export const NavigationError = defineErrors({
  /** An entry names a module that cannot be sorted or a collection that does not exist. */
  navigation_entry_unknown: 422,
  /** The list misses an entry, e.g. a collection made meanwhile; reload and sort again. */
  navigation_outdated: 409,
});
