import closeWithGrace from "close-with-grace";
import type { FastifyBaseLogger, FastifyInstance } from "fastify";
import { pino } from "pino";
import { type Environment, loadEnvironment } from "./config/environment.ts";
import { loggerOptions } from "./logging/logger.ts";

type Built = Pick<FastifyInstance, "close" | "listen">;

/**
 * Runs an app as a process: listens, closes it on SIGTERM and SIGINT, and exits with code 1 when
 * the start fails. `name` starts its log messages, e.g. `server_stopping`.
 */
export async function run(
  name: "server" | "worker",
  build: (options: { environment: Environment; logger: FastifyBaseLogger }) => Promise<Built>,
  portOf: (environment: Environment) => number,
): Promise<void> {
  const environment = loadEnvironment(process.env);
  const logger = pino(loggerOptions(environment));

  try {
    const app = await build({ environment, logger });

    closeWithGrace({ delay: 10_000 }, async ({ err, signal }) => {
      if (err) logger.error({ err }, `${name}_crashed`);
      else logger.info({ signal }, `${name}_stopping`);
      await app.close();
    });

    try {
      await app.listen({ host: environment.HOST, port: portOf(environment) });
    } catch (error) {
      await app.close();
      throw error;
    }
  } catch (err) {
    logger.fatal({ err }, `${name}_start_failed`);
    process.exitCode = 1;
  }
}
