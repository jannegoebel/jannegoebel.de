import { LANGUAGES, type Language } from "@jg/content/plain";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { type FieldErrors, fieldOf, withoutErrors } from "@/components/pages/editor/fields.ts";
import { useFieldFocus } from "@/components/pages/editor/use-field-focus.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import type { SaveProblem } from "@/lib/content/autosave.ts";
import { issuesOf } from "@/lib/content/collection-cache.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/**
 * The problems of a form at their fields: its own before it is sent, and the API's after. The
 * first one gets the focus, in its language. Fields have the id `fieldId(path)`.
 */
export function useFormProblems({
  text,
  pathOf = (path) => path,
}: {
  /** The text of a problem, where the one for its code is not enough. */
  text?: (problem: SaveProblem) => string | null;
  /** The field that shows a path of the API, e.g. `tags` for `tags.3`. */
  pathOf?: (path: string) => string;
} = {}) {
  const { t } = useTranslation();
  const issueText = useIssueText();
  const translateError = useTranslateError();
  const { setLanguage } = useEditLanguage();
  const { reveal, focusField } = useFieldFocus("form");
  const [errors, setErrors] = useState<FieldErrors>({});

  const show = (problems: SaveProblem[]) => {
    const shown = problems.map(({ path, code }) => ({ path: pathOf(path), code }));
    setErrors(
      Object.fromEntries(
        shown.map((problem) => [problem.path, text?.(problem) ?? issueText(problem.code)]),
      ),
    );
    const { path, language } = fieldOf(shown[0]!.path);
    if (language) setLanguage(language);
    focusField(path);
  };

  return {
    errors,
    /** The field the first problem led to, so a form opens what hides it. */
    reveal,
    /** The problems of a localized field, by language. */
    localized: (path: string): Partial<Record<Language, string>> =>
      Object.fromEntries(
        LANGUAGES.flatMap((language) => {
          const message = errors[`${path}.${language}`];
          return message === undefined ? [] : [[language, message]];
        }),
      ),
    show,
    /** Forgets the problems at these paths and below: what was there has changed. */
    clear: (...paths: string[]) => setErrors((current) => withoutErrors(current, ...paths)),
    /** After a failed save: at the fields the API names, or as a message. The input stays. */
    fail: (error: unknown) => {
      const problems = [...issuesOf(error)].map(([path, code]) => ({ path, code }));
      if (problems.length > 0) return show(problems);
      const code = errorCode(error);
      toast.error(t("modules.notSaved"), {
        description: code === "network_error" ? t("modules.offline") : translateError(code),
      });
    },
  };
}
