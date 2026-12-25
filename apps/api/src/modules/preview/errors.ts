import { defineErrors } from "../../errors/app-error.ts";

export const PreviewError = defineErrors({
  /** The preview token expired or never existed; the website ends the draft mode. */
  preview_token_invalid: 401,
});
