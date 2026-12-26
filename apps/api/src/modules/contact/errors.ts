import { defineErrors } from "../../errors/app-error.ts";

export const ContactError = defineErrors({
  contact_method_not_found: 404,
  /** The order misses a contact method or names one twice: reload and sort again. */
  contact_methods_outdated: 409,
});
