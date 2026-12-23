import { createHmac, timingSafeEqual } from "node:crypto";

/** As the API's worker sends them: the time in milliseconds, and its HMAC-SHA256 in hex. */
export const PURGE_TIMESTAMP_HEADER = "x-purge-timestamp";
export const PURGE_SIGNATURE_HEADER = "x-purge-signature";

/** Older calls are refused, so a recorded one cannot be sent again much later. */
export const PURGE_MAX_AGE_MS = 5 * 60 * 1000;

/** Whether a purge comes from the worker: signed with the shared secret, and recent. */
export function isSignedPurge(headers: Headers, secret: string, now = Date.now()): boolean {
  const timestamp = headers.get(PURGE_TIMESTAMP_HEADER) ?? "";
  const signature = headers.get(PURGE_SIGNATURE_HEADER) ?? "";
  if (!/^\d{1,15}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > PURGE_MAX_AGE_MS) {
    return false;
  }
  const expected = createHmac("sha256", secret).update(timestamp).digest();
  const given = Buffer.from(signature, "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
