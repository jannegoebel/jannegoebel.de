import { type Browser, expect, type Page, test } from "@playwright/test";
import { ownClientIp, SIGNED_OUT } from "../../src/client.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { API_URL, DASHBOARD_URL, E2E_USER } from "../../src/environment.ts";
import { mailsTo, waitForMailMatching } from "../../src/mailpit.ts";
import { skipMailSpacing } from "../../src/redis.ts";
import { renewSharedSession } from "../../src/session.ts";

/** A browser that never signed in, as a client of its own. */
async function freshBrowser(browser: Browser) {
  const context = await browser.newContext(SIGNED_OUT);
  const page = await context.newPage();
  await ownClientIp(page);
  return { context, page };
}

/** The next mail with this subject to the User, and the dashboard link in it. */
async function linkInNextMail(subject: string, before: Set<string>, path: string) {
  const mail = await waitForMailMatching(
    E2E_USER.email,
    (candidate) => !before.has(candidate.id) && candidate.subject === subject,
  );
  return mail.text.match(new RegExp(`https?://\\S+${path}#token=[\\w.-]+`))![0];
}

const seenMails = async () => new Set((await mailsTo(E2E_USER.email)).map(({ id }) => id));

/** Asks for a link from the sign-in page, through the given entry. */
async function askForLink(page: Page, entry: string, kind: string) {
  await page.goto(`${DASHBOARD_URL}/sign-in`);
  await page.getByLabel("Username oder E-Mail").fill(E2E_USER.email);
  await page.getByRole("link", { name: entry }).click();
  await expect(page).toHaveURL(`${DASHBOARD_URL}/request-link?for=${kind}`);
  // The address from the sign-in field comes along.
  await expect(page.getByLabel("E-Mail")).toHaveValue(E2E_USER.email);
  await page.getByRole("button", { name: "Link senden" }).click();
  await expect(page).toHaveURL(`${DASHBOARD_URL}/check-mail?for=${kind}`);
}

let userId = "";

// Each asks for a mail to the one User; a person would wait a minute between two.
test.beforeEach(async ({ page }) => {
  const me = await (await page.request.get(`${API_URL}/internal/v1/me`)).json();
  userId = me.data.id;
  await skipMailSpacing(userId);
});

test("a magic link signs in with one click, and only once", async ({ browser }) => {
  const first = await freshBrowser(browser);
  const second = await freshBrowser(browser);
  try {
    const before = await seenMails();
    await askForLink(first.page, "Link per E-Mail senden", "magic");
    await expect(
      first.page.getByRole("button", { name: /^Erneut senden in \d+ s$/ }),
    ).toBeDisabled();
    await onEveryDevice(first.page, "dashboard-check-mail-magic", "Prüfe dein Postfach");

    const link = await linkInNextMail("Bei jannegoebel.de anmelden", before, "/magic-link");
    await first.page.goto(link);
    // The token leaves the address bar at once.
    await expect(first.page).toHaveURL(`${DASHBOARD_URL}/magic-link`);
    await onEveryDevice(first.page, "dashboard-magic-link", "Mit Link anmelden", {
      reload: false,
    });
    await first.page.getByRole("button", { name: "Anmelden" }).click();
    await expect(first.page).toHaveURL(`${DASHBOARD_URL}/`);

    // A link that was used leads to a new one.
    await second.page.goto(link);
    await second.page.getByRole("button", { name: "Anmelden" }).click();
    await expect(second.page).toHaveURL(`${DASHBOARD_URL}/link-expired?for=magic`);
    await onEveryDevice(second.page, "dashboard-link-expired", "Link abgelaufen");
    await second.page.getByRole("link", { name: "Neuen Link anfordern" }).click();
    await expect(second.page).toHaveURL(`${DASHBOARD_URL}/request-link?for=magic`);
  } finally {
    await first.context.close();
    await second.context.close();
  }
});

test("a new password by mail, which signs out everywhere", async ({ browser, page }) => {
  const { context, page: other } = await freshBrowser(browser);
  const newPassword = "a new e2e password";
  try {
    const before = await seenMails();
    await askForLink(other, "Passwort vergessen?", "reset");
    const link = await linkInNextMail("Neues Passwort setzen", before, "/reset-password");
    await other.goto(link);
    await onEveryDevice(other, "dashboard-reset-password", "Neues Passwort setzen", {
      reload: false,
    });
    await other.getByLabel("Neues Passwort").fill("short");
    await other.getByRole("button", { name: "Passwort speichern" }).click();
    await expect(other.getByText("Das Passwort braucht mindestens 10 Zeichen.")).toBeVisible();
    await other.getByLabel("Neues Passwort").fill(newPassword);
    await other.getByRole("button", { name: "Passwort speichern" }).click();
    await expect(other).toHaveURL(`${DASHBOARD_URL}/sign-in`);
    await expect(other.getByText("Passwort gespeichert")).toBeVisible();

    // The shared session ended with it.
    await page.goto(DASHBOARD_URL);
    await expect(page).toHaveURL(/\/sign-in\?returnTo=/);
  } finally {
    await context.close();
    await restorePassword(page);
    await renewSharedSession(browser);
  }
});

/** Back to the password the other tests sign in with, by mail as before, through the API. */
async function restorePassword(page: Page) {
  const before = await seenMails();
  await skipMailSpacing(userId);
  const headers = { origin: DASHBOARD_URL, "x-forwarded-for": "203.0.113.250" };
  await page.request.post(`${API_URL}/internal/v1/auth/request-password-reset`, {
    data: { email: E2E_USER.email },
    headers,
  });
  const link = await linkInNextMail("Neues Passwort setzen", before, "/reset-password");
  const token = new URL(link).hash.replace("#token=", "");
  const reset = await page.request.post(`${API_URL}/internal/v1/auth/reset-password`, {
    data: { token, newPassword: E2E_USER.password },
    headers,
  });
  expect(reset.ok(), await reset.text()).toBe(true);
}
