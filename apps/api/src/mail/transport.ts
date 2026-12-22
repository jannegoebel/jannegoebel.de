import type { Environment } from "../config/environment.ts";
import { createGraphTransport } from "./transport.graph.ts";
import { createSmtpTransport } from "./transport.smtp.ts";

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

/**
 * Microsoft Graph in production, SMTP to Mailpit everywhere else (ADR 0006).
 */
export function createMailTransport(environment: Environment): MailTransport {
  return environment.MAIL_TRANSPORT === "graph"
    ? createGraphTransport(environment)
    : createSmtpTransport(environment);
}
