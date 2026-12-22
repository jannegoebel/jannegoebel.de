// `pnpm --filter api uploads:reprocess [--purpose image]`: renders the variants of every ready
// upload again from its original, e.g. after new widths. Runs on the server, with its environment.
import { parseArgs } from "node:util";
import { pino } from "pino";
import { createApplication } from "../app.ts";
import { loadEnvironment } from "../config/environment.ts";
import { UPLOAD_PURPOSE_NAMES, type UploadPurpose } from "../modules/uploads/purposes.ts";

const { values } = parseArgs({ options: { purpose: { type: "string" } } });
const purpose = values.purpose as UploadPurpose | undefined;
if (purpose && !UPLOAD_PURPOSE_NAMES.includes(purpose)) {
  console.error(`Unknown purpose ${purpose}; one of ${UPLOAD_PURPOSE_NAMES.join(", ")}`);
  process.exit(1);
}

const app = await createApplication({
  environment: loadEnvironment(process.env),
  logger: pino({ level: "warn" }),
});

try {
  await app.ready();
  const ids = await app.uploads.readyIds(purpose);
  const counts = { reprocessed: 0, skipped: 0, failed: 0 };
  for (const id of ids) {
    try {
      counts[await app.uploads.reprocess(id)] += 1;
    } catch (error) {
      counts.failed += 1;
      console.error(`${id}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  console.log(
    `${ids.length} upload(s): ${counts.reprocessed} reprocessed, ${counts.skipped} skipped, ${counts.failed} failed`,
  );
  if (counts.failed > 0) process.exitCode = 1;
} finally {
  await app.close();
}
