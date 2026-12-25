import type { Language } from "@jg/content/plain";
import { createContext, useContext } from "react";

export const EditLanguage = createContext<{
  language: Language;
  setLanguage: (next: Language) => void;
}>({ language: "de", setLanguage: () => {} });

/** The language every localized field of the page shows. */
export const useEditLanguage = () => useContext(EditLanguage);
