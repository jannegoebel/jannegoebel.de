import { defineErrors } from "../../errors/app-error.ts";

export const LegalPageError = defineErrors({
  /** For the website: never published, so there is nothing to show. */
  legal_page_not_found: 404,
  legal_version_not_found: 404,
  /** Changed meanwhile, e.g. in another tab: reload, the draft here is not saved. */
  legal_page_conflict: 409,
  /** Discarding needs a version to go back to. */
  legal_page_not_published: 409,
  /** A language is empty or has an image; issues name it. */
  legal_page_incomplete: 422,
  /** Before the last version's date or after today. */
  effective_date_invalid: 422,
});
