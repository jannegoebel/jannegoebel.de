import type { FastifyError, FastifySchemaValidationError } from "fastify";
import fastifyPlugin from "fastify-plugin";
import { AppError, type ErrorIssue } from "./app-error.ts";
import { CoreError } from "./core-errors.ts";

/** A custom zod message that is a code, e.g. `slug_taken`, is passed on as the issue code. */
const ISSUE_CODE = /^[a-z][a-z0-9_]*(\.[a-z0-9_]+)*$/;

/** Client errors raised by Fastify or its plugins, by status. Others become `bad_request`. */
const CLIENT_ERRORS = {
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  413: "payload_too_large",
  429: "rate_limited",
} as const;

function toIssues(validation: FastifySchemaValidationError[]): ErrorIssue[] {
  return validation.map(({ instancePath, keyword, message }) => ({
    path: instancePath.slice(1).replaceAll("/", "."),
    code: message && ISSUE_CODE.test(message) ? message : keyword,
  }));
}

function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error;

  const { validation, statusCode } = (error ?? {}) as Partial<FastifyError>;
  if (Array.isArray(validation)) {
    return CoreError("validation_failed", { cause: error, issues: toIssues(validation) });
  }
  if (typeof statusCode === "number" && statusCode >= 400 && statusCode < 500) {
    const code = CLIENT_ERRORS[statusCode as keyof typeof CLIENT_ERRORS] ?? "bad_request";
    return CoreError(code, { cause: error });
  }
  return CoreError("internal_server_error", { cause: error });
}

/**
 * Answers every error with `{ ok: false, message: <code>, data: null }`, plus `issues` for
 * validation errors and `data` where an error brings some. Unknown errors become
 * `internal_server_error` and never reveal their message.
 */
export const errorHandlerPlugin = fastifyPlugin(
  async (app) => {
    app.setNotFoundHandler(() => {
      throw CoreError("not_found");
    });

    app.setErrorHandler((error, request, reply) => {
      const appError = toAppError(error);

      if (appError.statusCode >= 500) {
        request.log.error({ err: appError.cause ?? appError, code: appError.code }, appError.code);
      } else {
        request.log.warn({ code: appError.code, issues: appError.issues }, appError.code);
      }

      // Bypasses the route's response schema: a code the route did not declare must still reach
      // the client instead of failing serialization and turning into a 500.
      if (appError.headers) reply.headers(appError.headers);
      return reply
        .status(appError.statusCode)
        .serializer(JSON.stringify)
        .send({
          ok: false,
          message: appError.code,
          data: appError.data ?? null,
          ...(appError.issues && { issues: appError.issues }),
        });
    });
  },
  { name: "error-handler" },
);
