export const LANGUAGES = ["de", "en"] as const;
export type Language = (typeof LANGUAGES)[number];
export const FALLBACK_LANGUAGE: Language = "de";

/** Only an explicit choice is stored; otherwise the browser's language applies. */
export const LANGUAGE_STORAGE_KEY = "jannegoebel-dashboard-language";
