import { defineErrors } from "../../errors/app-error.ts";

export const ApiKeyError = defineErrors({
  /** Missing, unknown or revoked; which one is nobody's business. */
  api_key_invalid: 401,
  api_key_not_found: 404,
  api_key_name_taken: 409,
});
