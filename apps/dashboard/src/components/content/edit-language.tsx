import type { Language } from "@jg/content/plain";
import { type ReactNode, useState } from "react";
import { EditLanguage } from "./edit-language-context.ts";

/** One language for every localized field of a page, so a language can be translated in one go. */
export function EditLanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("de");
  return <EditLanguage value={{ language, setLanguage }}>{children}</EditLanguage>;
}
