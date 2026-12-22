import type { MailTransport, OutgoingMail } from "../../src/mail/transport.ts";

export type FakeMailOptions = {
  /** How many deliveries fail before one works. */
  failures?: number;
  /** What they fail with. */
  failWith?: (mail: OutgoingMail) => Error;
};

/** As real servers do, the message repeats the address. */
export const smtpError = (responseCode: number) => (mail: OutgoingMail) =>
  Object.assign(new Error(`${responseCode} <${mail.to}> unavailable`), {
    code: "EENVELOPE",
    responseCode,
  });

/** Records mails instead of sending them. */
export function fakeMailTransport({
  failures = 0,
  failWith = smtpError(450),
}: FakeMailOptions = {}) {
  const sent: OutgoingMail[] = [];
  let attempts = 0;
  let closed = false;

  const transport: MailTransport = {
    sendMail: async (mail) => {
      attempts += 1;
      if (attempts <= failures) throw failWith(mail);
      sent.push(mail);
    },
    close: () => {
      closed = true;
    },
  };
  return { transport, sent, attempts: () => attempts, closed: () => closed };
}
