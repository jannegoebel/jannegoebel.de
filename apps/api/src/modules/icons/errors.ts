import { defineErrors } from "../../errors/app-error.ts";

export const IconError = defineErrors({
  /** The set has no icon of that name. */
  icon_not_found: 422,
});
