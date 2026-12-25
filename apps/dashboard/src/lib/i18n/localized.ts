import type { Language, Localized } from "@jg/content/plain";
import { useTranslation } from "react-i18next";

/** The dashboard's own language, to show a `Localized` value as the User reads the dashboard. */
export function useLocalized(): <T>(value: Localized<T>) => T {
  const { i18n } = useTranslation();
  const language: Language = i18n.resolvedLanguage === "en" ? "en" : "de";
  return (value) => value[language];
}
