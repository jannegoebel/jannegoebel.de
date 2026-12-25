/**
 * The variables the website's server reads: the URLs, the API key and the secret of the purge
 * webhook. The single list for the
 * `astro:env` schema, the check before the server starts and the check that none ends up in the
 * build.
 */
export const URL_VARIABLES = ["API_URL", "WEBSITE_URL"] as const;
export const SECRET_VARIABLES = ["API_KEY", "WEBSITE_PURGE_SECRET"] as const;

/** As the API requires it of its own copy. */
const PURGE_SECRET_MIN_LENGTH = 32;

/** As the API makes them: `jg_` and 43 characters of base64url. */
const API_KEY = /^jg_[A-Za-z0-9_-]{43}$/;

function isHttpUrl(value: string): boolean {
  return URL.canParse(value) && ["http:", "https:"].includes(new URL(value).protocol);
}

/** What is wrong with the environment, by variable; never includes a value. */
export function environmentProblems(source: Record<string, string | undefined>): string[] {
  const urls = URL_VARIABLES.flatMap((name) => {
    const value = source[name]?.trim();
    if (!value) return [`${name} is not set`];
    return isHttpUrl(value) ? [] : [`${name} must be an http(s) URL`];
  });
  const key = source.API_KEY?.trim();
  const keyProblem = !key
    ? ["API_KEY is not set; create one with pnpm --filter api api-keys:create website"]
    : API_KEY.test(key)
      ? []
      : ["API_KEY must look like an API key (jg_ and 43 characters)"];
  const secret = source.WEBSITE_PURGE_SECRET?.trim();
  const secretProblem = !secret
    ? ["WEBSITE_PURGE_SECRET is not set; use the same as the API"]
    : secret.length < PURGE_SECRET_MIN_LENGTH
      ? [`WEBSITE_PURGE_SECRET must be at least ${PURGE_SECRET_MIN_LENGTH} characters`]
      : [];
  return [...urls, ...keyProblem, ...secretProblem];
}
