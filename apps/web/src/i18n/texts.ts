import de from "./de.json";
import en from "./en.json";
import type { Locale } from "./routes.ts";

/** Both files must have exactly the same keys; a missing one fails the type check. */
type SameKeys<T> = { [K in keyof T]: T[K] extends string ? string : SameKeys<T[K]> };
type Texts = SameKeys<typeof de>;

de satisfies SameKeys<typeof en>;
const texts: Record<Locale, Texts> = { de, en };

/** The website's own texts in one language; content comes from the API. */
export function textsFor(locale: Locale): Texts {
  return texts[locale];
}

export { fill } from "./fill.ts";
