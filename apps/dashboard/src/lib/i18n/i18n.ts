import i18n from "i18next";
import LanguageDetector from "i18next-browser-languagedetector";
import { initReactI18next } from "react-i18next";
import { FALLBACK_LANGUAGE, LANGUAGE_STORAGE_KEY, LANGUAGES, type Language } from "./languages.ts";
import { resources } from "./resources.ts";

void i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    supportedLngs: LANGUAGES,
    fallbackLng: FALLBACK_LANGUAGE,
    // "de-AT" and "en-GB" use "de" and "en".
    load: "languageOnly",
    nonExplicitSupportedLngs: true,
    ns: ["common", "errors"],
    defaultNS: "common",
    // Resources are bundled, so initialisation finishes before the first render.
    initAsync: false,
    interpolation: { escapeValue: false },
    detection: {
      order: ["localStorage", "navigator"],
      lookupLocalStorage: LANGUAGE_STORAGE_KEY,
      // Detection never stores; only setLanguage does, so a browser change still applies.
      caches: [],
    },
  });

function syncDocumentLanguage(language: string) {
  document.documentElement.lang = language;
}
syncDocumentLanguage(i18n.resolvedLanguage ?? FALLBACK_LANGUAGE);
i18n.on("languageChanged", syncDocumentLanguage);

/** Switches the language and remembers the choice in this browser. */
export function setLanguage(language: Language): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // The choice then lasts until the page is reloaded.
  }
  void i18n.changeLanguage(language);
}

export { i18n };
