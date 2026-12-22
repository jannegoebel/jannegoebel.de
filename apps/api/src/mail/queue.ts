import fastifyPlugin from "fastify-plugin";
import { defineQueue } from "../infrastructure/jobs.ts";
import type { MailMessage } from "./messages.ts";

/** Six attempts within about five minutes: later, a sign-in code would be of no use anyway. */
export const MAIL_QUEUE = defineQueue<MailMessage>({
  name: "mail",
  attempts: 6,
  retryDelayMs: 10_000,
  concurrency: 5,
});

declare module "fastify" {
  interface FastifyInstance {
    mail: {
      /** Queues a mail; the worker renders and sends it. */
      send: (message: MailMessage) => Promise<void>;
    };
  }
}

/** The API's side of the mail pipeline. */
export const mailPlugin = fastifyPlugin(
  async (app) => {
    const producer = app.jobs.producer(MAIL_QUEUE);
    app.decorate("mail", { send: (message) => producer.add(message) });
  },
  { name: "mail", dependencies: ["jobs"] },
);
