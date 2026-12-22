import type { ErrorIssue } from "./internal/types.gen.ts";

const REQUEST_ID_HEADER = "x-request-id";

/** Codes the client sets itself; every other code comes from the API. */
export const CLIENT_ERROR_CODES = [
  "network_error",
  "service_unavailable",
  "unknown",
  // The bucket refused the upload, e.g. because its URL expired.
  "upload_rejected",
] as const;

/** Seconds to wait from a `Retry-After` header (seconds or an HTTP date), if there is one. */
export function retryAfterSeconds(headers: Headers): number | undefined {
  const value = headers.get("retry-after")?.trim();
  if (!value) return undefined;
  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  return Number.isFinite(seconds) ? Math.max(0, Math.ceil(seconds)) : undefined;
}

function isErrorEnvelope(
  body: unknown,
): body is { ok: false; message: string; data?: unknown; issues?: ErrorIssue[] } {
  const candidate = body as { ok?: unknown; message?: unknown } | null;
  return candidate?.ok === false && typeof candidate.message === "string";
}

/**
 * Every failed API call, as one type. `code` is the API's error code (the envelope's `message`),
 * `network_error` when the API could not be reached, or `service_unavailable`/`unknown` when the
 * answer was not the API's envelope. `useTranslateError()` turns it into text.
 */
export class ApiError extends Error {
  override readonly name = "ApiError";
  readonly code: string;
  /** HTTP status; undefined for network errors. Query retries read it. */
  readonly status: number | undefined;
  /** Field problems for `validation_failed`, by dot-separated path. */
  readonly issues: ErrorIssue[];
  /** More about the problem, for the codes whose route documents it; usually null. */
  readonly data: unknown;
  /** Quote it when reporting a problem; it is in the API's logs. */
  readonly requestId: string | undefined;
  /** For `rate_limited`: seconds until trying again makes sense. */
  readonly retryAfter: number | undefined;

  constructor(
    code: string,
    options: {
      status?: number;
      issues?: ErrorIssue[];
      data?: unknown;
      requestId?: string;
      retryAfter?: number;
      cause?: unknown;
    } = {},
  ) {
    super(code, { cause: options.cause });
    this.code = code;
    this.status = options.status;
    this.issues = options.issues ?? [];
    this.data = options.data ?? null;
    this.requestId = options.requestId;
    this.retryAfter = options.retryAfter;
  }

  /** Builds the error from what the generated client caught: a parsed body, or a network failure. */
  static from(error: unknown, response: Response | undefined): ApiError {
    if (error instanceof ApiError) return error;
    if (!response) return new ApiError("network_error", { cause: error });

    const details = {
      status: response.status,
      requestId: response.headers.get(REQUEST_ID_HEADER) ?? undefined,
      retryAfter: retryAfterSeconds(response.headers),
      cause: error,
    };
    if (isErrorEnvelope(error))
      return new ApiError(error.message, { ...details, issues: error.issues, data: error.data });
    // Not our envelope, e.g. a proxy's error page while the API is down.
    return new ApiError(response.status >= 500 ? "service_unavailable" : "unknown", details);
  }
}

/**
 * The code of any caught error. The generated query options type their error as the envelope,
 * but the client turns every failure into an `ApiError`; anything else is a bug and `unknown`.
 */
export function errorCode(error: unknown): string {
  return error instanceof ApiError ? error.code : "unknown";
}
