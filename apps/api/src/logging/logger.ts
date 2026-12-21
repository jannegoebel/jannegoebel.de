import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { LogController, type FastifyRequest, type FastifyServerOptions } from "fastify";
import { stdSerializers, type LoggerOptions } from "pino";
import type { Environment } from "../config/environment.ts";
import { redact, redactUrl } from "./redact.ts";

export const REQUEST_ID_HEADER = "x-request-id";

/** Accepts a caller's request ID only if it is short and safe to log. */
const VALID_REQUEST_ID = /^[\w.-]{1,128}$/;

const serializeError = (error: Error) => redact({ ...stdSerializers.err(error) });

export function loggerOptions(
  environment: Pick<Environment, "NODE_ENV" | "LOG_LEVEL">,
): LoggerOptions {
  return {
    level: environment.LOG_LEVEL,
    ...(environment.NODE_ENV === "development" && {
      transport: {
        target: "pino-pretty",
        options: { translateTime: "HH:MM:ss.l", ignore: "pid,hostname" },
      },
    }),
    formatters: {
      log: (object) => redact(object),
    },
    serializers: {
      req: (request: FastifyRequest) => ({
        method: request.method,
        url: redactUrl(request.url),
        host: request.host,
        remoteAddress: request.ip,
      }),
      err: serializeError,
      cause: serializeError,
    },
  };
}

/**
 * Server options that take or generate the request ID and log it as `requestId`. Requests to the
 * given paths, such as container probes, are not logged.
 */
export function requestLoggingOptions({ quietPaths = [] }: { quietPaths?: string[] } = {}) {
  return {
    requestIdHeader: false,
    logController: new LogController({
      requestIdLogLabel: "requestId",
      disableRequestLogging: (request) => quietPaths.includes(request.url),
    }),
    genReqId: (request: IncomingMessage) => {
      const incoming = request.headers[REQUEST_ID_HEADER];
      return typeof incoming === "string" && VALID_REQUEST_ID.test(incoming)
        ? incoming
        : randomUUID();
    },
  } satisfies FastifyServerOptions;
}
