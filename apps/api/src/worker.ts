import { run } from "./run.ts";
import { createWorkerApplication } from "./worker-app.ts";

await run("worker", createWorkerApplication, (environment) => environment.WORKER_PORT);
