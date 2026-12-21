import { createHash, randomInt, timingSafeEqual } from "node:crypto";

/** Without 0, O, 1 and I, which are easy to mix up when read from a log. */
export const SETUP_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const LENGTH = 8;

/** A fresh setup code, shown as two groups: `7K4F-Q9X2`. */
export function generateSetupCode(): string {
  const characters = Array.from(
    { length: LENGTH },
    () => SETUP_CODE_ALPHABET[randomInt(SETUP_CODE_ALPHABET.length)],
  );
  return `${characters.slice(0, 4).join("")}-${characters.slice(4).join("")}`;
}

/** Accepts the code in any case, with or without the dash and spaces. */
export function normalizeSetupCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "");
}

export function hashSetupCode(code: string): string {
  return createHash("sha256").update(normalizeSetupCode(code)).digest("hex");
}

/** Compares in constant time, so the response time reveals nothing about the code. */
export function setupCodeMatches(input: string, storedHash: string): boolean {
  return timingSafeEqual(Buffer.from(hashSetupCode(input), "hex"), Buffer.from(storedHash, "hex"));
}
