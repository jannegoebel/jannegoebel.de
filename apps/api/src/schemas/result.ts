import { z } from "zod";
import type { ErrorDefinitions, ErrorStatus } from "../errors/app-error.ts";
import { DEFAULT_ERRORS } from "../errors/core-errors.ts";

export const ErrorIssueSchema = z
  .object({
    path: z.string().meta({ description: "Dot-separated path of the invalid field" }),
    code: z.string().min(1).meta({ description: "Stable code the dashboard translates" }),
  })
  .meta({ id: "ErrorIssue" });

/** A success response: `{ ok: true, message, data }`. */
export function ResultSchemaOf<Data extends z.ZodType>(data: Data) {
  return z.object({ ok: z.literal(true), message: z.string().min(1), data });
}

/** An error response whose `message` is one of the given codes. */
export function ErrorResultSchemaOf<const Code extends string>(...codes: [Code, ...Code[]]) {
  return z.object({
    ok: z.literal(false),
    message: z.enum(codes),
    data: z.null(),
    issues: z.array(ErrorIssueSchema).optional(),
  });
}

type ErrorResultSchema = ReturnType<typeof ErrorResultSchemaOf<string>>;

/**
 * A route's error responses, grouped by status, so generated clients get the exact codes per
 * status. The default errors every route can answer are always included.
 *
 * @example
 * response: { 200: ResultSchemaOf(PageSchema), ...errorResponses(PageError.only("page_not_found")) }
 */
export function errorResponses(
  ...groups: ErrorDefinitions[]
): Partial<Record<ErrorStatus, ErrorResultSchema>> {
  const codesByStatus = new Map<ErrorStatus, [string, ...string[]]>();

  for (const group of [DEFAULT_ERRORS, ...groups]) {
    for (const [code, status] of Object.entries(group)) {
      const codes = codesByStatus.get(status);
      if (!codes) codesByStatus.set(status, [code]);
      else if (!codes.includes(code)) codes.push(code);
    }
  }

  return Object.fromEntries(
    [...codesByStatus]
      .sort(([a], [b]) => a - b)
      .map(([status, codes]) => [status, ErrorResultSchemaOf(...codes)]),
  );
}

/** Builds a success response body. */
export function success<Data>(data: Data, message = "ok") {
  return { ok: true as const, message, data };
}
