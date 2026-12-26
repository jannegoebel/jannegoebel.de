import type { Localized } from "@jg/content/plain";
import type { SaveProblem } from "../content/autosave.ts";
import { missingLanguages } from "../content/localized.ts";

const DOMAIN = /^(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,}$/i;

export const isDomain = (host: string): boolean => DOMAIN.test(host);

/** Whether a link is complete, as the API asks for it: one of the protocols and a real domain. */
export function isLink(text: string, protocols: readonly string[]): boolean {
  if (/\s/.test(text)) return false;
  const url = URL.parse(text);
  return url !== null && protocols.includes(url.protocol) && isDomain(url.hostname);
}

/**
 * What a localized text still lacks. A `required` one that is empty in both languages is simply
 * missing; with one of them filled, the other one is.
 */
export function localizedProblems(
  path: string,
  value: Localized<string>,
  required: boolean,
): SaveProblem[] {
  const missing = missingLanguages(value, required);
  return missing.map((language) => ({
    path: `${path}.${language}`,
    code: missing.length === 1 ? `missing_${language}` : "required",
  }));
}
