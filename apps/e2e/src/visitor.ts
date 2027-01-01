import { type Browser, type BrowserContextOptions, expect } from "@playwright/test";
import { collectBrowserErrors } from "./browser-errors.ts";
import { SIGNED_OUT } from "./client.ts";
import { DEVICES } from "./devices.ts";
import { SIGNED_IN } from "./environment.ts";

// The people of the flows through dashboard and website.

/** Someone who only visits the website, and every host their browser asks. */
export async function visit(browser: Browser, options: BrowserContextOptions = {}) {
  const context = await browser.newContext({
    ...SIGNED_OUT,
    viewport: DEVICES.macbook,
    ...options,
  });
  const page = await context.newPage();
  const hosts = new Set<string>();
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith("http")) hosts.add(url.origin);
  });
  return { page, hosts, errors: collectBrowserErrors(page), close: () => context.close() };
}

/** The User on the phone, over the bottom bar and the list of modules. */
export async function onPhone(browser: Browser) {
  const context = await browser.newContext({
    storageState: SIGNED_IN,
    viewport: DEVICES.iphone,
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  const module = async (name: string) => {
    await page
      .getByRole("navigation", { name: "Navigation" })
      .getByRole("link", { name: "Module", exact: true })
      .tap();
    await page
      .getByRole("main")
      .getByRole("link", { name: new RegExp(`^${name}`) })
      .tap();
  };
  return { page, module, errors: collectBrowserErrors(page), close: () => context.close() };
}

/** What the dashboard saves arrives with the worker's purge, two seconds after the last change. */
export const arrives = (check: () => Promise<void>) => expect(check).toPass({ timeout: 20_000 });
