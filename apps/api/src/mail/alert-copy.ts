import type { Language } from "../i18n/languages.ts";
import type { Alert, AlertKind } from "./messages.ts";

/** Times in alerts are local: the one User lives in Germany. */
export const ALERT_TIME_ZONE = "Europe/Berlin";

type KindCopy = {
  subject: (alert: Alert) => string;
  intro: (alert: Alert, date: (iso: string) => string) => string;
};

type AlertCopy = {
  facts: Record<"time" | "device" | "network" | "method" | "queue" | "expires", string>;
  button: string;
  /** Under account alerts: both cases, as the design wants. */
  closing: string;
  jobClosing: string;
  graphClosing: string;
  unknown: string;
  deviceOn: (browser: string, system: string) => string;
  methods: Record<NonNullable<Alert["method"]>, string>;
  kinds: Record<AlertKind, KindCopy>;
  /** "20.12.2026, 21:04 Uhr" */
  time: (iso: string) => string;
  date: (iso: string) => string;
};

const formatter = (locale: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat(locale, { timeZone: ALERT_TIME_ZONE, ...options });
const deTime = formatter("de-DE", { dateStyle: "medium", timeStyle: "short" });
const enTime = formatter("en-GB", { dateStyle: "medium", timeStyle: "short" });
const deDate = formatter("de-DE", { dateStyle: "long" });
const enDate = formatter("en-GB", { dateStyle: "long" });

/** Days from now until a date, rounded up; 0 on the day itself, negative once past. */
export function daysUntil(iso: string, now = Date.now()) {
  return Math.ceil((Date.parse(iso) - now) / (24 * 60 * 60 * 1000));
}

/** The texts of the dashboard's design system (MailAlert). */
export const ALERT_COPY: Record<Language, AlertCopy> = {
  de: {
    facts: {
      time: "Zeit",
      device: "Gerät",
      network: "Netz",
      method: "Methode",
      queue: "Queue",
      expires: "Läuft ab",
    },
    button: "Konto prüfen",
    closing:
      "Das warst du? Dann musst du nichts tun. Das warst du nicht? Beende die Session und ändere dein Passwort.",
    jobClosing:
      "Details stehen im Log des Workers. Weitere Fehler dieser Queue kommen frühestens in einer Stunde wieder per Mail.",
    graphClosing:
      "Erneuere das Secret im Microsoft Entra Admin Center und trage es mit dem neuen Ablaufdatum in die Umgebung des Servers ein.",
    unknown: "Unbekannt",
    deviceOn: (browser, system) => `${browser} auf ${system}`,
    methods: {
      password: "Passwort",
      password_and_code: "Passwort und Code",
      magic_link: "Magic Link",
      google: "Google",
    },
    kinds: {
      new_device: {
        subject: () => "Anmeldung von einem neuen Gerät",
        intro: () => "dein Konto wurde gerade auf einem Gerät genutzt, das es noch nicht kannte.",
      },
      failed_sign_ins: {
        subject: ({ count }) => `${count} fehlgeschlagene Anmeldungen`,
        intro: ({ count }) =>
          `in den letzten 15 Minuten ist die Anmeldung ${count}-mal gescheitert. Unten steht der letzte Versuch.`,
      },
      password_changed: {
        subject: () => "Passwort geändert",
        intro: () => "dein Passwort wurde gerade geändert. Alle anderen Sessions sind beendet.",
      },
      password_reset: {
        subject: () => "Passwort zurückgesetzt",
        intro: () =>
          "dein Passwort wurde gerade über einen Link zurückgesetzt. Alle Sessions sind beendet.",
      },
      second_factor_enabled: {
        subject: () => "Code per E-Mail aktiviert",
        intro: () => "nach dem Passwort fragt die Anmeldung jetzt nach einem Code per E-Mail.",
      },
      second_factor_disabled: {
        subject: () => "Code per E-Mail abgeschaltet",
        intro: () => "die Anmeldung fragt nach dem Passwort jetzt nicht mehr nach einem Code.",
      },
      google_linked: {
        subject: () => "Google verknüpft",
        intro: () => "mit dem verknüpften Google-Konto kannst du dich jetzt anmelden.",
      },
      google_unlinked: {
        subject: () => "Google getrennt",
        intro: () => "die Anmeldung mit Google ist jetzt nicht mehr möglich.",
      },
      job_failed: {
        subject: () => "Ein Hintergrund-Job ist gescheitert",
        intro: () => "ein Job ist auch nach allen Versuchen gescheitert.",
      },
      graph_secret_expiring: {
        subject: () => "Zugang zum Mailversand läuft ab",
        intro: ({ expiresAt }, date) => {
          const days = daysUntil(expiresAt!);
          if (days < 0)
            return `das Secret für den Mailversand ist am ${date(expiresAt!)} abgelaufen.`;
          const when = days === 0 ? "heute" : days === 1 ? "morgen" : `in ${days} Tagen`;
          return `das Secret für den Mailversand läuft ${when} ab. Danach verschickt das Dashboard keine Mails mehr.`;
        },
      },
    },
    time: (iso) => `${deTime.format(new Date(iso))} Uhr`,
    date: (iso) => deDate.format(new Date(iso)),
  },
  en: {
    facts: {
      time: "Time",
      device: "Device",
      network: "Network",
      method: "Method",
      queue: "Queue",
      expires: "Expires",
    },
    button: "Check account",
    closing:
      "Was it you? Then there is nothing to do. Was it not you? End the session and change your password.",
    jobClosing:
      "The details are in the worker's log. Further failures of this queue come by mail again in an hour at the earliest.",
    graphClosing:
      "Renew the secret in the Microsoft Entra admin center and put it into the server's environment with its new expiry date.",
    unknown: "Unknown",
    deviceOn: (browser, system) => `${browser} on ${system}`,
    methods: {
      password: "Password",
      password_and_code: "Password and code",
      magic_link: "Magic link",
      google: "Google",
    },
    kinds: {
      new_device: {
        subject: () => "Sign-in from a new device",
        intro: () => "your account was just used on a device it did not know.",
      },
      failed_sign_ins: {
        subject: ({ count }) => `${count} failed sign-ins`,
        intro: ({ count }) =>
          `signing in failed ${count} times in the last 15 minutes. The last attempt is below.`,
      },
      password_changed: {
        subject: () => "Password changed",
        intro: () => "your password was just changed. All other sessions have ended.",
      },
      password_reset: {
        subject: () => "Password reset",
        intro: () => "your password was just reset with a link. All sessions have ended.",
      },
      second_factor_enabled: {
        subject: () => "Code by email switched on",
        intro: () => "after the password, signing in now asks for a code by email.",
      },
      second_factor_disabled: {
        subject: () => "Code by email switched off",
        intro: () => "after the password, signing in no longer asks for a code.",
      },
      google_linked: {
        subject: () => "Google linked",
        intro: () => "you can now sign in with the linked Google account.",
      },
      google_unlinked: {
        subject: () => "Google unlinked",
        intro: () => "signing in with Google is no longer possible.",
      },
      job_failed: {
        subject: () => "A background job failed",
        intro: () => "a job failed even after all attempts.",
      },
      graph_secret_expiring: {
        subject: () => "Access for sending mail expires",
        intro: ({ expiresAt }, date) => {
          const days = daysUntil(expiresAt!);
          if (days < 0) return `the secret for sending mail expired on ${date(expiresAt!)}.`;
          const when = days === 0 ? "today" : days === 1 ? "tomorrow" : `in ${days} days`;
          return `the secret for sending mail expires ${when}. After that, the dashboard sends no more mails.`;
        },
      },
    },
    time: (iso) => enTime.format(new Date(iso)),
    date: (iso) => enDate.format(new Date(iso)),
  },
};

/** Alerts about the account, as opposed to the system. */
export function isAccountAlert(kind: AlertKind) {
  return kind !== "job_failed" && kind !== "graph_secret_expiring";
}
