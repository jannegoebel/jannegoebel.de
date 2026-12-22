import type { FastifyInstance } from "fastify";
import fastifyPlugin from "fastify-plugin";
import { defineQueue } from "../../infrastructure/jobs.ts";
import { NIGHTLY } from "../../maintenance/worker.ts";
import { createUploadsRepository } from "./repository.ts";
import { createUploadsService, type UploadsService } from "./service.ts";
import type { ImageLimits } from "./variants.ts";

/** Storage that is briefly unreachable gets about two and a half minutes. */
export const IMAGES_QUEUE = defineQueue<{ id: string }>({
  name: "images",
  attempts: 5,
  retryDelayMs: 10_000,
  // Each job decodes a whole photo; two keep the worker's memory in bounds.
  concurrency: 2,
});

declare module "fastify" {
  interface FastifyInstance {
    uploads: UploadsService;
  }
}

export type UploadsOptions = {
  /** Tests make them small. */
  limits?: ImageLimits;
};

/** The service, as both processes use it. */
function uploadsService(app: FastifyInstance, limits: ImageLimits | undefined) {
  const images = app.jobs.producer(IMAGES_QUEUE);
  return createUploadsService({
    repository: createUploadsRepository(app.mongo.database),
    storage: app.storage,
    // The upload's id as the job's: completing twice queues it once.
    enqueue: (id) => images.add({ id }, { id }),
    log: app.log,
    limits,
  });
}

/** The API's side: announce, complete and read uploads; the worker renders them. */
export const uploadsPlugin = fastifyPlugin(
  async (app, { limits, connect }: UploadsOptions & { connect: boolean }) => {
    if (connect) await createUploadsRepository(app.mongo.database).prepare();
    app.decorate("uploads", uploadsService(app, limits));
  },
  { name: "uploads", dependencies: ["database", "jobs", "storage"] },
);

/** The worker's side: renders the variants of completed uploads. */
export const uploadsWorkerPlugin = fastifyPlugin(
  async (app, { limits }: UploadsOptions) => {
    const uploads = uploadsService(app, limits);

    app.jobs.worker(IMAGES_QUEUE, async ({ id }, { final }) => {
      try {
        await uploads.process(id);
      } catch (error) {
        // The dashboard waits for `ready` or `failed`; after the last attempt it gets `failed`.
        if (final) await uploads.processingFailed(id);
        throw error;
      }
      app.log.info({ upload: id }, "upload_processed");
    });

    app.maintenance.register("uploads-cleanup", NIGHTLY, async () => {
      const { deleted } = await uploads.cleanUp();
      app.log.info({ deleted }, "uploads_cleaned_up");
    });
  },
  { name: "uploads-worker", dependencies: ["database", "jobs", "storage", "maintenance-worker"] },
);
