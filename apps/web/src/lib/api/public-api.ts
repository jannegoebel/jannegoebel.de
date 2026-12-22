import { client } from "./public/client.gen.ts";

/** A page waits this long for the API before it gives up. */
const TIMEOUT_MS = 5_000;

/**
 * Every failed call to the API, as one type. `code` is the API's error code, `network_error` when
 * it could not be reached in time, or `service_unavailable`/`unknown` when the answer was not its
 * envelope.
 */
export class PublicApiError extends Error {
  override readonly name = "PublicApiError";
  readonly code: string;
  /** HTTP status; undefined when there was no answer. */
  readonly status: number | undefined;
  /** Finds the request in the API's logs. */
  readonly requestId: string | undefined;

  constructor(code: string, response: Response | undefined, cause: unknown) {
    super(code, { cause });
    this.code = code;
    this.status = response?.status;
    this.requestId = response?.headers.get("x-request-id") ?? undefined;
  }

  static from(error: unknown, response: Response | undefined): PublicApiError {
    if (!response) return new PublicApiError("network_error", response, error);
    const body = error as { ok?: unknown; message?: unknown } | null;
    if (body?.ok === false && typeof body.message === "string")
      return new PublicApiError(body.message, response, error);
    const code = response.status >= 500 ? "service_unavailable" : "unknown";
    return new PublicApiError(code, response, error);
  }
}

/**
 * Points the generated client at the API with the website's key, limits the waiting time and
 * types every error. The key stays on this server: no script imports the client.
 */
export function configurePublicApi(apiUrl: string, apiKey: string, timeout = TIMEOUT_MS): void {
  client.setConfig({
    baseUrl: apiUrl.replace(/\/+$/, ""),
    headers: { "x-api-key": apiKey },
    fetch: (input, init) => fetch(input, { ...init, signal: AbortSignal.timeout(timeout) }),
  });
  client.interceptors.error.clear();
  client.interceptors.error.use((error, response) => PublicApiError.from(error, response));
}

/**
 * Awaits a call and unwraps the envelope; fails with a `PublicApiError`:
 * `await dataOf(getStatus({ throwOnError: true }))`.
 */
export async function dataOf<Data>(call: Promise<{ data: { data: Data } }>): Promise<Data> {
  const { data } = await call;
  return data.data;
}
