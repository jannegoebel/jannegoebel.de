import type { AnyFieldApi, AnyFormApi } from "@tanstack/react-form";
import { useTranslation } from "react-i18next";
import { ApiError } from "@/lib/api/api-error.ts";

/** What the field shows: its own checks once it was left or the form sent, and the server's. */
export function fieldErrors(field: AnyFieldApi): string[] {
  const { errors, errorMap, isTouched } = field.state.meta;
  const shown = isTouched || field.form.state.submissionAttempts > 0;
  const own = shown ? errors.filter((error): error is string => typeof error === "string") : [];
  const server = typeof errorMap.onServer === "string" ? [errorMap.onServer] : [];
  return [...new Set([...server, ...own])];
}

/** A server error belongs to the value it was about; a new value removes it. */
export function clearServerError(field: AnyFieldApi): void {
  if (field.state.meta.errorMap.onServer === undefined) return;
  field.setMeta((meta) => ({ ...meta, errorMap: { ...meta.errorMap, onServer: undefined } }));
}

/**
 * Puts the API's field problems (`issues` of `validation_failed`) on the form's fields. Returns
 * false if the error had none for these fields, so it shows above the form instead.
 */
export function applyIssues(
  form: AnyFormApi,
  error: unknown,
  text: (code: string) => string,
): boolean {
  if (!(error instanceof ApiError) || error.code !== "validation_failed") return false;
  const fields = new Set(Object.keys(form.state.values as object));
  const known = error.issues.filter(({ path }) => fields.has(path));
  for (const { path, code } of known) {
    form.setFieldMeta(path, (meta) => ({
      ...meta,
      errorMap: { ...meta.errorMap, onServer: text(code) },
    }));
  }
  return known.length > 0;
}

/**
 * The text for an issue code: zod's own (`too_small`), or the API's for its custom codes, which
 * `errors.json` holds; anything else is asked to be checked.
 */
export function useIssueText(): (code: string) => string {
  const { t, i18n } = useTranslation();
  return (code) => {
    if (i18n.exists(`form.issues.${code}`)) return t(`form.issues.${code}` as "form.issues.other");
    if (i18n.exists(code, { ns: "errors" })) return t(code as "unknown", { ns: "errors" });
    return t("form.issues.other");
  };
}
