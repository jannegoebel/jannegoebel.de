import type { MailTransport, OutgoingMail } from "../../src/mail/transport.ts";

/** Records mails instead of sending them. `failures` makes the first deliveries fail. */
export function fakeMailTransport({ failures = 0 }: { failures?: number } = {}) {
  const sent: OutgoingMail[] = [];
  let attempts = 0;
  let closed = false;

  const transport: MailTransport = {
    sendMail: async (mail) => {
      attempts += 1;
      if (attempts <= failures) {
        // As real servers do, the message repeats the address.
        throw Object.assign(new Error(`550 <${mail.to}> unavailable`), {
          code: "EENVELOPE",
          responseCode: 550,
        });
      }
      sent.push(mail);
    },
    close: () => {
      closed = true;
    },
  };
  return { transport, sent, attempts: () => attempts, closed: () => closed };
}
