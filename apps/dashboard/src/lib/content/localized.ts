import { LANGUAGES, type Language, type Localized } from "@jg/content/plain";

const other = (language: Language): Language => (language === "de" ? "en" : "de");

/** Whether a language of a value still needs a text: the other has one, or the field must. */
export function missingLanguages(value: Localized<string>, required: boolean): Language[] {
  const filled = (language: Language) => value[language].trim() !== "";
  return LANGUAGES.filter((language) => !filled(language) && (filled(other(language)) || required));
}
