import { createApplication } from "./app.ts";
import { run } from "./run.ts";

await run("server", createApplication, (environment) => environment.PORT);
