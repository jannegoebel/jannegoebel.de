import { defineErrors } from "../../errors/app-error.ts";

export const SetupError = defineErrors({
  setup_code_invalid: 403,
  setup_done: 409,
});
