import type { Page } from "@playwright/test";
import { randomInt } from "node:crypto";
import { API_URL } from "./environment.ts";

/**
 * Makes the page a client of its own for the API, through X-Forwarded-For (the e2e API trusts
 * it). Signing in is limited per IP, and every test signs in from 127.0.0.1 otherwise.
 */
export async function ownClientIp(page: Page): Promise<string> {
  const ip = `198.51.${randomInt(0, 256)}.${randomInt(1, 255)}`;
  await page.route(`${API_URL}/**`, (route) =>
    route.continue({ headers: { ...route.request().headers(), "x-forwarded-for": ip } }),
  );
  return ip;
}

/** No session: as a browser that never signed in. */
export const SIGNED_OUT = { storageState: { cookies: [], origins: [] } };
