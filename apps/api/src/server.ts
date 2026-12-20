import closeWithGrace from "close-with-grace";
import { pino } from "pino";
import { createApplication } from "./app.ts";
import { loadEnvironment } from "./config/environment.ts";
import { loggerOptions } from "./logging/logger.ts";

const environment = loadEnvironment(process.env);
const logger = pino(loggerOptions(environment));

try {
  const app = await createApplication({ environment, logger });

  closeWithGrace({ delay: 10_000 }, async ({ err, signal }) => {
    if (err) logger.error({ err }, "server_crashed");
    else logger.info({ signal }, "server_stopping");
    await app.close();
  });

  try {
    await app.listen({ host: environment.HOST, port: environment.PORT });
  } catch (error) {
    await app.close();
    throw error;
  }
} catch (err) {
  logger.fatal({ err }, "server_start_failed");
  process.exitCode = 1;
}
