import type { FastifyInstance } from "fastify";
import fastifyPlugin from "fastify-plugin";
import { createHmac } from "node:crypto";
import { defineQueue, PermanentJobError } from "../../infrastructure/jobs.ts";

/**
 * Empties the website's cache. A page hangs on navigation and overview, so the whole cache goes
 * at once; at this size that is cheaper than tracking what depends on what. About two and a half
 * minutes of retries; after that the website's 60 seconds of cache have long run out anyway.
 */
export const WEBSITE_QUEUE = defineQueue<Record<string, never>>({
  name: "website",
  attempts: 6,
  retryDelayMs: 5_000,
  concurrency: 1,
});

/** Quick changes in a row, e.g. three saves and a publish, empty the cache once. */
export const PURGE_DEBOUNCE_MS = 2_000;
const PURGE_JOB = "purge";

export const PURGE_PATH = "/purge";
export const PURGE_TIMESTAMP_HEADER = "x-purge-timestamp";
export const PURGE_SIGNATURE_HEADER = "x-purge-signature";

/** HMAC-SHA256 of the timestamp in hex; the website checks it and that it is recent. */
export function purgeSignature(secret: string, timestamp: string): string {
  return createHmac("sha256", secret).update(timestamp).digest("hex");
}

declare module "fastify" {
  interface FastifyContextConfig {
    /** A successful answer changed what the website shows: its cache is emptied. */
    purgesWebsite?: boolean;
  }
  interface FastifyInstance {
    /** Queues emptying the website's cache; never fails the request that changed something. */
    purgeWebsite: () => Promise<void>;
  }
}

/** The API's side: routes with `purgesWebsite` queue a purge after they succeed. */
export const websitePurgePlugin = fastifyPlugin(
  async (app) => {
    const producer = app.jobs.producer(WEBSITE_QUEUE);
    app.decorate("purgeWebsite", async () => {
      try {
        await producer.add({}, { debounce: { id: PURGE_JOB, ms: PURGE_DEBOUNCE_MS } });
      } catch (err) {
        // Without the purge the website shows the change once its cache runs out.
        app.log.warn({ err }, "website_purge_not_queued");
      }
    });
    // Before the answer leaves, so whoever saw the change can rely on the purge being queued.
    app.addHook("onSend", async (request, reply) => {
      if (request.routeOptions.config.purgesWebsite && reply.statusCode < 300) {
        await app.purgeWebsite();
      }
    });
  },
  { name: "website-purge", dependencies: ["jobs"] },
);

export type WebsiteWorkerOptions = { websiteUrl: string; secret: string };

/** Calls the website's `POST /purge`; a refusal is final, an outage is tried again. */
export async function purgeWebsite(
  { websiteUrl, secret }: WebsiteWorkerOptions,
  now = Date.now(),
): Promise<void> {
  const timestamp = String(now);
  let response: Response;
  try {
    response = await fetch(`${websiteUrl}${PURGE_PATH}`, {
      method: "POST",
      headers: {
        [PURGE_TIMESTAMP_HEADER]: timestamp,
        [PURGE_SIGNATURE_HEADER]: purgeSignature(secret, timestamp),
      },
      signal: AbortSignal.timeout(10_000),
    });
  } catch (cause) {
    throw new Error("website_unreachable", { cause });
  }
  await response.body?.cancel();
  if (response.ok) return;
  const message = `website_purge_failed status=${response.status}`;
  // A wrong secret or a website without the route will not get better by asking again.
  if (response.status < 500 && response.status !== 429) throw new PermanentJobError(message);
  throw new Error(message);
}

/** The worker's side: runs the purge jobs. */
export const websiteWorkerPlugin = fastifyPlugin(
  async (app: FastifyInstance, options: WebsiteWorkerOptions) => {
    app.jobs.worker(WEBSITE_QUEUE, async () => {
      await purgeWebsite(options);
      app.log.info("website_purged");
    });
  },
  { name: "website-worker", dependencies: ["jobs"] },
);
