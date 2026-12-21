/**
 * The variables the website's server reads, all http(s) URLs. The single list for the `astro:env`
 * schema, the check before the server starts and the check that none ends up in the build.
 */
export const URL_VARIABLES = ["API_URL", "WEBSITE_URL"] as const;

function isHttpUrl(value: string): boolean {
  return URL.canParse(value) && ["http:", "https:"].includes(new URL(value).protocol);
}

/** What is wrong with the environment, by variable; never includes a value. */
export function environmentProblems(source: Record<string, string | undefined>): string[] {
  return URL_VARIABLES.flatMap((name) => {
    const value = source[name]?.trim();
    if (!value) return [`${name} is not set`];
    return isHttpUrl(value) ? [] : [`${name} must be an http(s) URL`];
  });
}
