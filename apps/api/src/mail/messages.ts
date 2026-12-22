import type { Language } from "../i18n/languages.ts";

/** Whom a mail goes to. */
type Recipient = {
  to: string;
  language: Language;
  /** The User's full name; the greeting uses the first part. */
  name: string;
};

/** Mails with one button. */
export const LINK_MAILS = ["verify-email", "magic-link", "reset-password"] as const;
export type LinkMail = (typeof LINK_MAILS)[number];

/** What an alert is about. Account alerts link to the account page; the others do not. */
export const ALERT_KINDS = [
  "new_device",
  "failed_sign_ins",
  "password_changed",
  "password_reset",
  "second_factor_enabled",
  "second_factor_disabled",
  "google_linked",
  "google_unlinked",
  "job_failed",
  "graph_secret_expiring",
] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

/** The facts an alert names; each kind uses some of them. */
export type Alert = {
  kind: AlertKind;
  /** When it happened, as an ISO time. */
  at: string;
  device?: { browser: string | null; system: string | null } | null;
  /** Already shortened, as in the audit log. */
  network?: string | null;
  method?: "password" | "password_and_code" | "magic_link" | "google" | null;
  /** Failed sign-ins in the window. */
  count?: number;
  /** The queue of a failed job. */
  queue?: string;
  /** When the Graph secret expires, as a date. */
  expiresAt?: string;
};

/** One mail to send. It holds an address and a link or code, so it is never logged. */
export type MailMessage = Recipient &
  (
    | { template: LinkMail; url: string }
    | { template: "sign-in-code"; code: string }
    | { template: "alert"; alert: Alert; accountUrl: string }
  );

type LinkCopy = {
  subject: string;
  /** What the inbox shows next to the subject. */
  preview: string;
  intro: string;
  button: string;
  /** What to do if the mail comes unexpected. */
  unexpected: string;
};

type MailCopy = {
  hello: (firstName: string) => string;
  /** Above the link as text, for clients where the button does not work. */
  fallback: string;
  footer: string;
  links: Record<LinkMail, LinkCopy>;
  code: Omit<LinkCopy, "subject" | "button"> & {
    subject: (code: string) => string;
    /** Grouped to read; the box below has the plain digits to copy. */
    heading: (code: string) => string;
  };
};

const grouped = (code: string) => code.replace(/(\d{3})(?=\d)/g, "$1 ");

/** The texts as approved in the dashboard's design system (MailLink, MailCode). */
export const MAIL_COPY: Record<Language, MailCopy> = {
  de: {
    hello: (firstName) => `Hallo ${firstName},`,
    fallback: "Funktioniert der Button nicht? Kopiere diese Adresse in den Browser:",
    footer: "Automatische Mail vom Dashboard von jannegoebel.de.",
    links: {
      "verify-email": {
        subject: "Bestätige deine E-Mail",
        preview: "Danach kannst du dich anmelden.",
        intro:
          "mit diesem Link bestätigst du deine E-Mail-Adresse. Danach kannst du dich anmelden. Er gilt 24 Stunden.",
        button: "E-Mail bestätigen",
        unexpected: "Du hast kein Konto eingerichtet? Dann musst du nichts tun.",
      },
      "magic-link": {
        subject: "Bei jannegoebel.de anmelden",
        preview: "Der Link gilt 15 Minuten.",
        intro: "mit diesem Link meldest du dich einmal an. Er gilt 15 Minuten.",
        button: "Anmelden",
        unexpected: "Du hast keinen Link angefordert? Dann musst du nichts tun.",
      },
      "reset-password": {
        subject: "Neues Passwort setzen",
        preview: "Der Link gilt 1 Stunde.",
        intro:
          "mit diesem Link setzt du ein neues Passwort. Danach bist du auf allen Geräten abgemeldet. Er gilt 1 Stunde.",
        button: "Passwort setzen",
        unexpected:
          "Du hast kein neues Passwort angefordert? Dann musst du nichts tun, dein Passwort bleibt gleich.",
      },
    },
    code: {
      subject: (code) => `${code} ist dein Code`,
      preview: "Er gilt 5 Minuten.",
      heading: (code) => `Dein Code: ${grouped(code)}`,
      intro: "gib diesen Code ein, um die Anmeldung abzuschließen. Er gilt 5 Minuten.",
      unexpected:
        "Du meldest dich gerade nicht an? Dann kennt jemand dein Passwort. Ändere es auf der Kontoseite.",
    },
  },
  en: {
    hello: (firstName) => `Hello ${firstName},`,
    fallback: "The button does not work? Copy this address into your browser:",
    footer: "Automatic mail from the dashboard of jannegoebel.de.",
    links: {
      "verify-email": {
        subject: "Confirm your email",
        preview: "Then you can sign in.",
        intro:
          "use this link to confirm your email address. Then you can sign in. It is valid for 24 hours.",
        button: "Confirm email",
        unexpected: "You did not set up an account? Then there is nothing to do.",
      },
      "magic-link": {
        subject: "Sign in to jannegoebel.de",
        preview: "The link is valid for 15 minutes.",
        intro: "this link signs you in once. It is valid for 15 minutes.",
        button: "Sign in",
        unexpected: "You did not ask for a link? Then there is nothing to do.",
      },
      "reset-password": {
        subject: "Set a new password",
        preview: "The link is valid for 1 hour.",
        intro:
          "use this link to set a new password. Afterwards you are signed out on all devices. It is valid for 1 hour.",
        button: "Set password",
        unexpected:
          "You did not ask for a new password? Then there is nothing to do, your password stays the same.",
      },
    },
    code: {
      subject: (code) => `${code} is your code`,
      preview: "It is valid for 5 minutes.",
      heading: (code) => `Your code: ${grouped(code)}`,
      intro: "enter this code to finish signing in. It is valid for 5 minutes.",
      unexpected:
        "You are not signing in right now? Then someone knows your password. Change it on the account page.",
    },
  },
};
