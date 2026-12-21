import nodemailer from "nodemailer";
import type { Environment } from "../config/environment.ts";

export type OutgoingMail = {
  from: { name: string; address: string };
  to: string;
  subject: string;
  html: string;
  text: string;
  headers: Record<string, string>;
  attachments: { filename: string; path: string; cid: string }[];
};

/** How mails leave the worker; tests pass a fake. */
export type MailTransport = {
  sendMail: (mail: OutgoingMail) => Promise<unknown>;
  close?: () => void;
};

/** SMTP, e.g. to Mailpit. */
export function createMailTransport(
  environment: Pick<
    Environment,
    "MAIL_HOST" | "MAIL_PORT" | "MAIL_SECURE" | "MAIL_USER" | "MAIL_PASS"
  >,
): MailTransport {
  return nodemailer.createTransport({
    host: environment.MAIL_HOST,
    port: environment.MAIL_PORT,
    secure: environment.MAIL_SECURE,
    ...(environment.MAIL_USER && {
      auth: { user: environment.MAIL_USER, pass: environment.MAIL_PASS },
      // Never sends the password in the clear, even if the server would take it.
      requireTLS: !environment.MAIL_SECURE,
    }),
    // nodemailer waits up to two minutes by default. An attempt has to fail before the worker is
    // stopped for good, which is ten seconds after the signal.
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 8_000,
  });
}
