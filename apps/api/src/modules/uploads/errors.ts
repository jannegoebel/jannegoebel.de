import { defineErrors } from "../../errors/app-error.ts";

export const UploadError = defineErrors({
  upload_not_found: 404,
  /** The file never arrived in storage. */
  upload_missing: 409,
  /** What arrived is not what was announced. */
  upload_mismatch: 409,
  /** Not processed yet, or processing failed. */
  upload_not_ready: 409,
  upload_too_large: 413,
  upload_type_not_allowed: 415,
});
