// `pnpm --filter api user:recover [--email <new address>]`, only with a shell on the server.
import { parseArgs } from "node:util";
import { pino } from "pino";
import { createApplication } from "../app.ts";
import { loadEnvironment } from "../config/environment.ts";
import { recoverUser } from "../modules/account/recover.ts";

const { values } = parseArgs({ options: { email: { type: "string" } } });
const environment = loadEnvironment(process.env);
const app = await createApplication({
  environment,
  // Only problems; the result is printed for a person to read.
  logger: pino({ level: "warn" }),
});

try {
  await app.ready();
  const result = await recoverUser(app, values);
  console.log(
    [
      "Recovered:",
      "  second factor off, trusted devices and open links void",
      `  ${result.sessions} session(s) ended`,
      result.verificationSent
        ? `  new address ${result.email}; confirm it with the link from the mail and the password`
        : `  address ${result.email} unchanged`,
      "Sign in with the password; reset it by mail if needed.",
    ].join("\n"),
  );
} catch (error) {
  console.error(`Recovery failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  await app.close();
}
