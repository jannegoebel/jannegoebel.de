import { fileURLToPath } from "node:url";
import { UnrecoverableError } from "bullmq";
import fastifyPlugin from "fastify-plugin";
import { LOGO_CID } from "./layout.tsx";
import { MAIL_QUEUE } from "./queue.ts";
import { renderMail } from "./render.tsx";
import type { MailTransport } from "./transport.ts";

export const SENDER_NAME = "jannegoebel.de";

// `assets/` is next to `src` and `dist`: tsc only emits code, and the path is the same from both.
export const LOGO_PATH = fileURLToPath(new URL("../../assets/mail/logo.png", import.meta.url));

/**
 * A failed delivery without the server's message, which often repeats the recipient's address:
 * the error is logged, and stored in Redis until the next attempt.
 */
function deliveryError(error: unknown): Error {
  const { code, responseCode } = Object(error) as { code?: string; responseCode?: number };
  return Object.assign(new Error("mail_delivery_failed"), { code, responseCode });
}

export type MailWorkerOptions = {
  /** Sender address. */
  from: string;
  transport: MailTransport;
};

/** The worker's side of the mail pipeline: renders and sends what the API queued. */
export const mailWorkerPlugin = fastifyPlugin(
  async (app, { from, transport }: MailWorkerOptions) => {
    app.jobs.worker(MAIL_QUEUE, async (message) => {
      let rendered;
      try {
        rendered = await renderMail(message);
      } catch (cause) {
        // A template fails the same way every time.
        throw Object.assign(new UnrecoverableError("mail_render_failed"), { cause });
      }
      try {
        await transport.sendMail({
          from: { name: SENDER_NAME, address: from },
          to: message.to,
          ...rendered,
          // Keeps out-of-office replies away.
          headers: { "Auto-Submitted": "auto-generated" },
          attachments: [{ filename: "logo.png", path: LOGO_PATH, cid: LOGO_CID }],
        });
      } catch (error) {
        throw deliveryError(error);
      }
      app.log.info({ template: message.template, language: message.language }, "mail_sent");
    });
    app.addHook("onClose", async () => transport.close?.());
  },
  { name: "mail-worker", dependencies: ["jobs"] },
);
