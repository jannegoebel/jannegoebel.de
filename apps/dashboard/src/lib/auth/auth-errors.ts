import { ApiError, retryAfterSeconds } from "@/lib/api/api-error.ts";

/**
 * better-auth's codes, mapped onto the dashboard's own, which `errors.json` translates like every
 * other. Several become one where the difference must not show, e.g. an unknown user and a wrong
 * password.
 */
const AUTH_ERRORS = {
  INVALID_EMAIL_OR_PASSWORD: "invalid_credentials",
  INVALID_USERNAME_OR_PASSWORD: "invalid_credentials",
  EMAIL_NOT_VERIFIED: "email_not_verified",
  INVALID_TOKEN: "link_invalid",
  TOKEN_EXPIRED: "link_invalid",
  PASSWORD_TOO_SHORT: "password_too_short",
  PASSWORD_TOO_LONG: "password_too_long",
  INVALID_PASSWORD: "password_wrong",
  SESSION_NOT_FRESH: "session_not_fresh",
  INVALID_CODE: "code_invalid",
  OTP_HAS_EXPIRED: "code_expired",
  TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE: "code_attempts_exceeded",
  INVALID_TWO_FACTOR_COOKIE: "sign_in_expired",
  ALREADY_SIGNED_IN: "already_signed_in",
} as const;

/** Why the way back from Google ended on the sign-in page (`?error=`); see `googleError`. */
const GOOGLE_ERRORS = ["google_not_linked", "google_failed"] as const;

export type AuthErrorCode =
  | (typeof AUTH_ERRORS)[keyof typeof AUTH_ERRORS]
  | (typeof GOOGLE_ERRORS)[number];

/**
 * The code for better-auth's reason after Google. A Google account that is not linked, by
 * address or not, is told apart from everything else that can fail on the way.
 */
export function googleError(reason: string): AuthErrorCode {
  return ["account_not_linked", "signup_disabled"].includes(reason)
    ? "google_not_linked"
    : "google_failed";
}

type AuthFailure = { code?: string; status: number } | null;
type AuthResult<Data> =
  | { data: Data; error: null }
  | { data: null; error: NonNullable<AuthFailure> };
type FetchHooks = { onError: (context: { response: Response }) => void };

/** better-auth's error as an `ApiError`, so the dashboard handles every failure alike. */
function toApiError({ code, status }: NonNullable<AuthFailure>, response: Response | undefined) {
  const details = {
    status,
    // better-auth sends its own header; the API adds the standard one.
    retryAfter: response ? retryAfterSeconds(response.headers) : undefined,
    requestId: response?.headers.get("x-request-id") ?? undefined,
  };
  if (status === 429) return new ApiError("rate_limited", details);
  const mapped = code && code in AUTH_ERRORS ? AUTH_ERRORS[code as keyof typeof AUTH_ERRORS] : null;
  if (mapped) return new ApiError(mapped, details);
  if (status === 401) return new ApiError("unauthorized", details);
  return new ApiError(status >= 500 ? "service_unavailable" : "unknown", details);
}

/**
 * Calls better-auth and returns its data, or throws an `ApiError` as the generated client does.
 *
 * @example
 * await authRequest((fetchOptions) => authClient.signIn.email({ email, password, fetchOptions }));
 */
export async function authRequest<Data>(
  call: (fetchOptions: FetchHooks) => Promise<AuthResult<Data>>,
): Promise<Data> {
  let response: Response | undefined;
  let result: AuthResult<Data>;
  try {
    result = await call({ onError: (context) => void (response = context.response) });
  } catch (cause) {
    throw new ApiError("network_error", { cause });
  }
  if (result.error) throw toApiError(result.error, response);
  return result.data;
}
