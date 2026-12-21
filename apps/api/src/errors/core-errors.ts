import { defineErrors } from "./app-error.ts";

export const CoreError = defineErrors({
  validation_failed: 400,
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  rate_limited: 429,
  internal_server_error: 500,
});

/** Every route can answer these, so they are declared on every route. */
export const DEFAULT_ERRORS = CoreError.only(
  "validation_failed",
  "bad_request",
  "internal_server_error",
);
