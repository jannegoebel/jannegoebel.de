import { defineErrors } from "../../errors/app-error.ts";

export const ResumeError = defineErrors({
  resume_entry_not_found: 404,
});
