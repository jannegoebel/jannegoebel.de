// `pnpm --filter api api-keys:create <name>`: a key for the public API, e.g. for the website in
// development. The key is printed once; afterwards only its hash exists.
import { parseArgs } from "node:util";
import { pino } from "pino";
import { createApplication } from "../app.ts";
import { loadEnvironment } from "../config/environment.ts";

const { positionals } = parseArgs({ allowPositionals: true });
const name = positionals[0]?.trim();
if (!name) {
  console.error("Usage: pnpm --filter api api-keys:create <name>");
  process.exit(1);
}

const environment = loadEnvironment(process.env);
// Only problems; the result is printed for a person to read.
const app = await createApplication({ environment, logger: pino({ level: "warn" }) });

try {
  await app.ready();
  const { key } = await app.apiKeys.create({ name });
  await app.audit.record({ type: "api_key.created" });
  console.log(
    [
      `API key "${name}" created. It is shown only now:`,
      "",
      `  ${key}`,
      "",
      "For the website in development: API_KEY in apps/web/environments/.env.development.",
    ].join("\n"),
  );
} catch (error) {
  console.error(`No key created: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await app.close();
}
