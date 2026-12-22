import { defineErrors } from "../../errors/app-error.ts";

export const AccountError = defineErrors({
  /** The link is invalid or expired, or the password is wrong; which one is not told. */
  email_verification_failed: 400,
});
