import { type APIRequestContext, type Browser, expect, type Page, test } from "@playwright/test";
import { ownClientIp, SIGNED_OUT } from "../../src/client.ts";
import { API_URL, DASHBOARD_URL, E2E_USER } from "../../src/environment.ts";
import { mailsTo, waitForMailMatching } from "../../src/mailpit.ts";
import { expectNoHorizontalOverflow } from "../../src/overflow.ts";
import { saveScreenshot } from "../../src/screenshot.ts";

const DEVICES = {
  iphone: { width: 402, height: 874 },
  ipad: { width: 820, height: 1180 },
  macbook: { width: 1470, height: 956 },
  "4k": { width: 3840, height: 2160 },
};
const CODE_MAIL = /^(\d{6}) ist dein Code$/;

/** A browser of its own that signed in with the password, and its client IP. */
async function signedInBrowser(browser: Browser) {
  const context = await browser.newContext(SIGNED_OUT);
  const page = await context.newPage();
  const ip = await ownClientIp(page);
  await page.goto(`${DASHBOARD_URL}/sign-in`);
  await signIn(page);
  return { context, page, ip };
}

async function signIn(page: Page) {
  await page.getByLabel("Username oder E-Mail").fill(E2E_USER.username);
  await page.getByLabel("Passwort").fill(E2E_USER.password);
  await page.getByRole("button", { name: "Anmelden" }).click();
}

/** Calls better-auth as the page's browser, from its IP, as the dashboard would. */
function auth(request: APIRequestContext, ip: string, path: string, data: object) {
  return request.post(`${API_URL}/internal/v1/auth${path}`, {
    data,
    headers: { origin: DASHBOARD_URL, "x-forwarded-for": ip },
  });
}

// Changes the one User, so it runs alone. Its own browsers keep the shared session untouched.
test("after the password, the code from the mail", async ({ browser }) => {
  const owner = await signedInBrowser(browser);
  await expect(owner.page).toHaveURL(`${DASHBOARD_URL}/`);
  const enabled = await auth(owner.context.request, owner.ip, "/two-factor/enable", {
    password: E2E_USER.password,
  });
  expect(enabled.ok(), await enabled.text()).toBe(true);
  const before = new Set((await mailsTo(E2E_USER.email)).map(({ id }) => id));

  const other = await browser.newContext(SIGNED_OUT);
  try {
    const page = await other.newPage();
    await ownClientIp(page);
    await page.goto(`${DASHBOARD_URL}/sign-in?returnTo=%2F%3Fvia%3Dcode`);
    await signIn(page);
    await expect(page).toHaveURL(`${DASHBOARD_URL}/sign-in/code?returnTo=%2F%3Fvia%3Dcode`);
    await expect(
      page.getByRole("button", { name: /^Code erneut senden in \d+ s$/ }),
    ).toBeDisabled();

    // The page on every device, in both themes; a reload keeps the step.
    for (const [device, size] of Object.entries(DEVICES)) {
      for (const theme of ["light", "dark"] as const) {
        await page.setViewportSize(size);
        await page.emulateMedia({ colorScheme: theme });
        await page.reload();
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Code eingeben");
        await expectNoHorizontalOverflow(page);
        await saveScreenshot(page, `dashboard-sign-in-code-${device}-${theme}`);
      }
    }

    const mail = await waitForMailMatching(
      E2E_USER.email,
      ({ id, subject }) => !before.has(id) && CODE_MAIL.test(subject),
    );
    const code = CODE_MAIL.exec(mail.subject)![1]!;
    await page.getByLabel("Code aus der E-Mail").fill(code === "000000" ? "111111" : "000000");
    await expect(page.getByText("Der Code stimmt nicht.")).toBeVisible();
    // The sixth digit sends the code.
    await page.getByLabel("Code aus der E-Mail").fill(code);
    await expect(page).toHaveURL(`${DASHBOARD_URL}/?via=code`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Übersicht");
  } finally {
    await other.close();
    const disabled = await auth(owner.context.request, owner.ip, "/two-factor/disable", {
      password: E2E_USER.password,
    });
    const answer = await disabled.text();
    await owner.context.close();
    expect(disabled.ok(), answer).toBe(true);
  }
});
