import nodemailer from "nodemailer";
import type { SmtpEnvironment } from "../config/environment.ts";
import type { MailTransport } from "./transport.ts";

export function createSmtpTransport(environment: SmtpEnvironment): MailTransport {
  return nodemailer.createTransport({
    host: environment.MAIL_HOST,
    port: environment.MAIL_PORT,
    secure: environment.MAIL_SECURE,
    ...(environment.MAIL_USER && {
      auth: { user: environment.MAIL_USER, pass: environment.MAIL_PASS },
      // Never sends the password in the clear, even if the server would take it.
      requireTLS: !environment.MAIL_SECURE,
    }),
    // nodemailer waits up to two minutes by default.
    connectionTimeout: 5_000,
    greetingTimeout: 5_000,
    socketTimeout: 8_000,
  });
}
