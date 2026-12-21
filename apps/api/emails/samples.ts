import type { Language } from "../src/i18n/languages.ts";
import { LINK_MAILS, type MailMessage } from "../src/mail/messages.ts";

/** One mail of each kind, for the preview and the tests. */
export function sampleMails(language: Language): MailMessage[] {
  const recipient = { to: "janne@example.com", language, name: "Janne Göbel" };
  const url = "http://127.0.0.1:5110/magic-link#token=Vt3nQxKcRwYbZsPmLdHfGjTaEuNiOkWe";
  return [
    ...LINK_MAILS.map((template) => ({ ...recipient, template, url })),
    { ...recipient, template: "sign-in-code", code: "482915" },
  ];
}
