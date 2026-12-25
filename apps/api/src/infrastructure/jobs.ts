import { type Job, Queue, UnrecoverableError, Worker } from "bullmq";
import type { FastifyInstance } from "fastify";
import fastifyPlugin from "fastify-plugin";
import type { Redis } from "ioredis";

/**
 * A queue both processes know: the API adds jobs, the worker runs them. `Data` is what a job
 * carries; it is stored in Redis as JSON until the job is done.
 */
export type QueueDefinition<Data> = {
  name: string;
  /** How often a job runs before it counts as failed. */
  attempts: number;
  /** Delay before the second attempt; it doubles with every further one. */
  retryDelayMs: number;
  /** Jobs one worker process runs at the same time. */
  concurrency: number;
  /** Carries the type only. */
  readonly data?: Data;
};

export function defineQueue<Data>(definition: Omit<QueueDefinition<Data>, "data">) {
  return Object.freeze(definition) as QueueDefinition<Data>;
}

export type JobProducer<Data> = {
  /**
   * Queues a job. With an `id`, a second one is ignored while the first is not done. With
   * `debounce`, it waits that long and every job with the same id in that time replaces it and
   * waits again: three quick changes run one job.
   */
  add: (
    data: Data,
    options?: { id?: string; debounce?: { id: string; ms: number } },
  ) => Promise<void>;
  /** Queues a job by a cron pattern, in Berlin time; the same `id` replaces the schedule. */
  schedule: (id: string, pattern: string, data: Data) => Promise<void>;
};

/** Runs a job; `final` says whether a failure now is the last one. */
export type JobRunner<Data> = (data: Data, attempt: { final: boolean }) => Promise<void>;

/** Told the queue of every job that failed for good. */
export type FailureListener = (queue: string) => Promise<void>;

export type Jobs = {
  /** The adding side of a queue. */
  producer: <Data>(definition: QueueDefinition<Data>) => JobProducer<Data>;
  /** The running side of a queue: starts once the app is ready, stops when it closes. */
  worker: <Data>(definition: QueueDefinition<Data>, run: JobRunner<Data>) => void;
  /** Listens for jobs that failed for good, in this process's workers. */
  onFailure: (listener: FailureListener) => void;
};

declare module "fastify" {
  interface FastifyInstance {
    jobs: Jobs;
  }
}

export type JobsOptions = {
  /** Prefix of every BullMQ key; tests use their own. */
  prefix?: string;
  connect: boolean;
};

/** Thrown by a job that can never work: it is not run again. */
export class PermanentJobError extends UnrecoverableError {
  constructor(message: string, { cause }: ErrorOptions = {}) {
    super(message);
    this.cause = cause;
  }
}

/** Thrown by a job that was told when to come back, e.g. by `Retry-After`. */
export class RetryLaterError extends Error {
  readonly delayMs: number;

  constructor(message: string, { delayMs, ...options }: ErrorOptions & { delayMs: number }) {
    super(message, options);
    this.delayMs = delayMs;
  }
}

/** The delay before the next attempt: doubling, but never less than the job was told to wait. */
function backoff(retryDelayMs: number, attemptsMade: number, error?: Error): number {
  const doubling = retryDelayMs * 2 ** (attemptsMade - 1);
  return error instanceof RetryLaterError ? Math.max(doubling, error.delayMs) : doubling;
}

/**
 * An error listener that logs what goes wrong between BullMQ and Redis. During an outage every
 * connection fails again and again; the app's own connection has already logged that once.
 */
function logError(app: FastifyInstance, queue: string, message: string) {
  return (err: Error) => {
    if (app.redis.status === "ready") app.log.error({ err, queue }, message);
  };
}

async function closeConnection(connection: Redis) {
  // QUIT needs an open connection, and during an outage there is none.
  if (connection.status === "ready") await connection.quit();
  else connection.disconnect();
}

function createProducer<Data>(
  app: FastifyInstance,
  prefix: string,
  { name, attempts, retryDelayMs }: QueueDefinition<Data>,
): JobProducer<Data> {
  // A copy of the app's connection, because BullMQ brings its own key prefix. It fails fast while
  // Redis is down, so a request does not hang.
  const connection = app.redis.duplicate({
    keyPrefix: "",
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
  });
  // Jobs can hold addresses, links and codes, so none stays longer than needed. What failed for
  // good is in the log.
  const jobOptions = {
    attempts,
    backoff: { type: "custom", delay: retryDelayMs },
    removeOnComplete: true,
    removeOnFail: true,
  };
  const queue = new Queue(name, {
    connection,
    prefix,
    defaultJobOptions: jobOptions,
  });
  queue.on("error", logError(app, name, "job_queue_error"));

  app.addHook("onClose", async () => {
    await queue.close();
    await closeConnection(connection);
  });

  return {
    add: async (data, { id, debounce } = {}) => {
      await queue.waitUntilReady();
      await queue.add(name, data, {
        jobId: id,
        ...(debounce && {
          delay: debounce.ms,
          deduplication: { id: debounce.id, ttl: debounce.ms, extend: true, replace: true },
        }),
      });
    },
    schedule: async (id, pattern, data) => {
      await queue.waitUntilReady();
      await queue.upsertJobScheduler(
        id,
        { pattern, tz: "Europe/Berlin" },
        { name, data, opts: jobOptions },
      );
    },
  };
}

function createWorker<Data>(
  app: FastifyInstance,
  prefix: string,
  { name, concurrency }: QueueDefinition<Data>,
  run: JobRunner<Data>,
  failureListeners: FailureListener[],
): void {
  // The worker waits out an outage instead of giving up.
  const connection = app.redis.duplicate({ keyPrefix: "", maxRetriesPerRequest: null });
  const worker = new Worker(
    name,
    async (job: Job<Data>) => run(job.data, { final: job.attemptsMade + 1 >= job.opts.attempts! }),
    {
      connection,
      prefix,
      concurrency,
      autorun: false,
      // How soon the worker looks for Redis again, and so how long closing takes during an outage.
      // The default of 15 seconds is longer than the process has to shut down.
      runRetryDelay: 1_000,
      settings: {
        // The delay comes with the job, as every other option of the producer.
        backoffStrategy: (attemptsMade, _type, error, job) =>
          backoff((job!.opts.backoff as { delay: number }).delay, attemptsMade, error),
      },
    },
  );

  worker.on("failed", (job, err) => {
    /* c8 ignore next: BullMQ passes no job only when the job vanished from Redis */
    if (!job) return void app.log.error({ err, queue: name }, "job_failed");
    const { id, attemptsMade } = job;
    const attempts = job.opts.attempts!;
    const final = err instanceof UnrecoverableError || attemptsMade >= attempts;
    app.log[final ? "error" : "warn"](
      {
        err,
        ...(err.cause !== undefined && { cause: err.cause }),
        queue: name,
        job: id,
        attemptsMade,
        attempts,
      },
      final ? "job_failed" : "job_retrying",
    );
    if (!final) return;
    for (const listener of failureListeners) {
      listener(name).catch((err: unknown) =>
        app.log.error({ err, queue: name }, "job_failure_not_reported"),
      );
    }
  });
  worker.on("error", logError(app, name, "job_worker_error"));

  app.addHook("onReady", async () => {
    // Runs until the worker is closed. Should it ever stop by itself, the rejection ends the
    // process, so it is started afresh instead of idling.
    void worker.run();
  });
  app.addHook("onClose", async () => {
    // Waits for running jobs. One that is cut off anyway runs again on the next worker.
    await worker.close();
    await closeConnection(connection);
  });
}

/** BullMQ queues on the app's Redis. */
export const jobsPlugin = fastifyPlugin(
  async (app, { prefix = "jannegoebel", connect }: JobsOptions) => {
    const unavailable = () => {
      throw new Error("Jobs are not available without infrastructure");
    };
    const failureListeners: FailureListener[] = [];
    app.decorate<Jobs>("jobs", {
      producer: (definition) =>
        connect
          ? createProducer(app, prefix, definition)
          : { add: async () => unavailable(), schedule: async () => unavailable() },
      worker: (definition, run) =>
        connect ? createWorker(app, prefix, definition, run, failureListeners) : unavailable(),
      onFailure: (listener) => void failureListeners.push(listener),
    });
  },
  { name: "jobs", dependencies: ["redis"] },
);
