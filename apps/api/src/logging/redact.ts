export const REDACTED = "[redacted]";
const CIRCULAR = "[circular]";

const SENSITIVE_KEY =
  /pass(word|wd)?|secret|token|cookie|authorization|api[-_]?key|access[-_]?key|credential|signature/i;

export function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEY.test(key);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object") return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Copies plain objects and arrays at any depth, replacing values under sensitive keys. Other
 * values (errors, dates, buffers, class instances) pass through for pino's serializers.
 */
export function redact<T>(value: T, ancestors = new WeakSet<object>()): T {
  if (!Array.isArray(value) && !isPlainObject(value)) return value;
  if (ancestors.has(value)) return CIRCULAR as T;

  ancestors.add(value);
  let copy: unknown;
  if (Array.isArray(value)) {
    copy = value.map((item) => redact(item, ancestors));
  } else {
    copy = Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        isSensitiveKey(key) ? REDACTED : redact(entry, ancestors),
      ]),
    );
  }
  ancestors.delete(value);
  return copy as T;
}

/** Path segments that are secrets themselves, e.g. better-auth's `/reset-password/<token>`. */
const SECRET_PATH_SEGMENT = /(\/reset-password\/)[^/?#]+/;

/** The way back from an OAuth provider (Google, Apple): its code and better-auth's state are secrets. */
const OAUTH_CALLBACK = /\/auth\/callback\/[^/]+$/;
const OAUTH_SECRETS = new Set(["code", "state"]);

/** What someone looks for can be a home address. */
const LOCATION_SEARCH = /\/locations$/;

/** Replaces sensitive query parameter values and secret path segments, e.g. tokens in mail links. */
export function redactUrl(url: string): string {
  url = url.replace(SECRET_PATH_SEGMENT, `$1${REDACTED}`);
  const queryStart = url.indexOf("?");
  if (queryStart === -1) return url;

  const path = url.slice(0, queryStart).replace(/\/$/, "");
  const oauthCallback = OAUTH_CALLBACK.test(path);
  const locationSearch = LOCATION_SEARCH.test(path);
  const query = url
    .slice(queryStart + 1)
    .split("&")
    .map((pair) => {
      const separator = pair.indexOf("=");
      if (separator === -1) return pair;
      const rawKey = pair.slice(0, separator);
      const key = decodeKey(rawKey);
      const isPrivate =
        isSensitiveKey(key) ||
        (oauthCallback && OAUTH_SECRETS.has(key)) ||
        (locationSearch && key === "search");
      return isPrivate ? `${rawKey}=${REDACTED}` : pair;
    })
    .join("&");

  return `${url.slice(0, queryStart)}?${query}`;
}

function decodeKey(key: string): string {
  try {
    return decodeURIComponent(key.replaceAll("+", " "));
  } catch {
    return key;
  }
}
