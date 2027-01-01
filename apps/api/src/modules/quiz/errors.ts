import { defineErrors } from "../../errors/app-error.ts";

export const QuizError = defineErrors({
  quiz_question_not_found: 404,
  /** Another question reads the same in German or English. */
  quiz_question_duplicate: 409,
  /** With more questions than `QUIZ_LIMITS` an import could not read an export any more. */
  quiz_full: 409,
  /** Neither a CSV with the columns of the template nor a JSON list. */
  quiz_import_unreadable: 422,
  /** A file without questions, or without one that can be taken over. */
  quiz_import_empty: 422,
  quiz_import_too_many: 422,
});
