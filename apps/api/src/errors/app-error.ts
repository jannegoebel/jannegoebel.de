/** Statuses an API error may use; each becomes a response in the OpenAPI document. */
export type ErrorStatus = 400 | 401 | 403 | 404 | 409 | 410 | 413 | 415 | 422 | 429 | 500 | 503;

export type ErrorDefinitions = Readonly<Record<string, ErrorStatus>>;

export type ErrorIssue = {
  /** Dot-separated path of the invalid field, e.g. `blocks.0.level` */
  path: string;
  /** Stable code the dashboard translates */
  code: string;
};

export type AppErrorOptions = {
  cause?: unknown;
  issues?: ErrorIssue[];
  /** What the client needs to resolve it, as the route declares it; the response's `data`. */
  data?: unknown;
  /** Response headers, i.e. `Retry-After` with `rate_limited`. */
  headers?: Record<string, string>;
};

/** An error the client may see. Its `code` becomes the response `message`. */
export class AppError<Code extends string = string> extends Error {
  override readonly name = "AppError";
  readonly code: Code;
  readonly statusCode: ErrorStatus;
  // `declare` keeps the key absent when there are no issues.
  declare readonly issues?: ErrorIssue[];
  declare readonly data?: unknown;
  declare readonly headers?: Record<string, string>;

  constructor(code: Code, statusCode: ErrorStatus, options: AppErrorOptions = {}) {
    super(code, { cause: options.cause });
    this.code = code;
    this.statusCode = statusCode;
    if (options.issues) this.issues = options.issues;
    if (options.data !== undefined) this.data = options.data;
    if (options.headers) this.headers = options.headers;
  }
}

/**
 * Declares a module's error codes with their status. Returns a factory, plus the definitions
 * and `only(...)` to declare a route's subset in its schema.
 *
 * @example
 * export const PageError = defineErrors({ page_not_found: 404 });
 * throw PageError("page_not_found");
 */
export function defineErrors<const Definitions extends ErrorDefinitions>(definitions: Definitions) {
  type Code = keyof Definitions & string;

  const create = (code: Code, options?: AppErrorOptions) =>
    new AppError(code, definitions[code] as ErrorStatus, options);

  return Object.assign(create, {
    definitions: Object.freeze({ ...definitions }),
    only: <const Codes extends Code[]>(...codes: Codes) =>
      Object.freeze(Object.fromEntries(codes.map((code) => [code, definitions[code]]))) as Pick<
        Definitions,
        Codes[number]
      >,
  });
}
