import { fileURLToPath } from "node:url";
import fastifyPlugin from "fastify-plugin";
import { PermanentJobError, RetryLaterError } from "../infrastructure/jobs.ts";
import { MailDeliveryError } from "./delivery-error.ts";
import { LOGO_CID } from "./layout.tsx";
import { MAIL_QUEUE } from "./queue.ts";
import { renderMail } from "./render.tsx";
import type { MailTransport } from "./transport.ts";

export const SENDER_NAME = "jannegoebel.de";

// `assets/` is next to `src` and `dist`: tsc only emits code, and the path is the same from both.
export const LOGO_PATH = fileURLToPath(new URL("../../assets/mail/logo.png", import.meta.url));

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
        throw new PermanentJobError("mail_render_failed", { cause });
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
        const failure = MailDeliveryError.from(error);
        if (!failure.temporary) throw new PermanentJobError(failure.message, { cause: failure });
        if (failure.retryAfterMs === undefined) throw failure;
        throw new RetryLaterError(failure.message, {
          cause: failure,
          delayMs: failure.retryAfterMs,
        });
      }
      app.log.info({ template: message.template, language: message.language }, "mail_sent");
    });
    app.addHook("onClose", async () => transport.close?.());
  },
  { name: "mail-worker", dependencies: ["jobs"] },
);
