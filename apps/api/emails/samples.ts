import type { Language } from "../src/i18n/languages.ts";
import { type Alert, LINK_MAILS, type MailMessage } from "../src/mail/messages.ts";

/** One mail of each kind, for the preview and the tests. */
export function sampleMails(language: Language): MailMessage[] {
  const recipient = { to: "janne@example.com", language, name: "Janne Göbel" };
  const url = "http://127.0.0.1:5110/magic-link#token=Vt3nQxKcRwYbZsPmLdHfGjTaEuNiOkWe";
  return [
    ...LINK_MAILS.map((template) => ({ ...recipient, template, url })),
    { ...recipient, template: "sign-in-code", code: "482915" },
    ...sampleAlerts().map((alert) => ({
      ...recipient,
      template: "alert" as const,
      alert,
      accountUrl: "http://127.0.0.1:5110/account",
    })),
  ];
}

/** One alert of each kind. */
export function sampleAlerts(): Alert[] {
  const at = "2026-12-20T20:04:00.000Z";
  const client = {
    at,
    device: { browser: "Safari", system: "iOS" },
    network: "198.51.100.0/24",
  };
  return [
    { kind: "new_device", ...client, method: "magic_link" },
    { kind: "failed_sign_ins", ...client, device: { browser: null, system: "Windows" }, count: 5 },
    { kind: "password_changed", ...client },
    { kind: "password_reset", ...client, device: null, network: null },
    { kind: "second_factor_enabled", ...client },
    { kind: "second_factor_disabled", ...client },
    { kind: "google_linked", ...client },
    { kind: "google_unlinked", ...client },
    { kind: "job_failed", at, queue: "maintenance" },
    { kind: "graph_secret_expiring", at, expiresAt: "2027-01-10" },
  ];
}
