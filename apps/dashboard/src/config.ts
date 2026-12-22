/** Settings of the environment the dashboard runs in, from /config.js. */
export type RuntimeConfig = {
  /** The API, without a trailing slash. */
  apiUrl: string;
  /** The website, without a trailing slash. */
  websiteUrl: string;
  /** Whether the `/dev` pages exist; the API has the same switch (`DEV_ROUTES`). */
  devRoutes: boolean;
};

declare global {
  interface Window {
    /** Set by /config.js, which index.html loads before the app. */
    __APP_CONFIG__?: unknown;
  }
}

function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || !URL.canParse(value)) return false;
  return ["http:", "https:"].includes(new URL(value).protocol) && !value.endsWith("/");
}

/** Checks what /config.js set; the dev server already validated it, a production server may not. */
export function parseRuntimeConfig(value: unknown): RuntimeConfig {
  const candidate = (value ?? {}) as Partial<Record<keyof RuntimeConfig, unknown>>;
  const invalid = (["apiUrl", "websiteUrl"] as const).filter((key) => !isHttpUrl(candidate[key]));
  if (invalid.length > 0) {
    throw new Error(`Invalid /config.js: ${invalid.join(", ")} must be http(s) URLs`);
  }
  return Object.freeze({
    apiUrl: candidate.apiUrl as string,
    websiteUrl: candidate.websiteUrl as string,
    // A server that predates the switch shows no /dev pages.
    devRoutes: candidate.devRoutes === true,
  });
}

export const config = parseRuntimeConfig(window.__APP_CONFIG__);
