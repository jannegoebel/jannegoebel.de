import type { TFunction } from "i18next";
import { useTranslation } from "react-i18next";
import { i18n } from "./i18n.ts";

function errorText(t: TFunction<"errors">, code: string | undefined): string {
  if (code && i18n.exists(code, { ns: "errors" })) return t(code as "unknown");
  return t("unknown");
}

/**
 * The user-facing text for an API error code (`message` in the response envelope) or a
 * client-side code such as `network_error`. Codes without a translation fall back to `unknown`.
 * For use outside React, e.g. in a toast from a mutation callback; components use
 * `useTranslateError`, which updates when the language changes.
 */
export function translateError(code: string | undefined): string {
  return errorText(i18n.getFixedT(null, "errors"), code);
}

/**
 * `translateError` for components. It depends on the current `t`, so a language switch renders
 * again; a plain call would be memoised by the React Compiler and keep the old language.
 */
export function useTranslateError(): (code: string | undefined) => string {
  const { t } = useTranslation("errors");
  return (code) => errorText(t, code);
}
