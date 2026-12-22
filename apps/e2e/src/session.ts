import { type Browser, expect, type Page } from "@playwright/test";
import { ownClientIp, SIGNED_OUT } from "./client.ts";
import { DASHBOARD_URL, E2E_USER, SIGNED_IN } from "./environment.ts";

export async function signIn(page: Page, password: string = E2E_USER.password) {
  await page.getByLabel("Username oder E-Mail").fill(E2E_USER.username);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
}

/** A browser of its own, signed in with the password, as a client with its own IP. */
export async function signedInBrowser(browser: Browser, password: string = E2E_USER.password) {
  const context = await browser.newContext(SIGNED_OUT);
  const page = await context.newPage();
  const ip = await ownClientIp(page);
  await page.goto(`${DASHBOARD_URL}/sign-in`);
  await signIn(page, password);
  await expect(page).toHaveURL(`${DASHBOARD_URL}/`);
  return { context, page, ip };
}

/**
 * After a test ended every other session, e.g. by changing the password: a new shared session for
 * the tests after it, which read it when they start.
 */
export async function renewSharedSession(browser: Browser): Promise<void> {
  const { context } = await signedInBrowser(browser);
  await context.storageState({ path: SIGNED_IN });
  await context.close();
}
