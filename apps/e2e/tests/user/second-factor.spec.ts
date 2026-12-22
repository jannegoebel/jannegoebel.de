import { expect, type Page, test } from "@playwright/test";
import { ownClientIp, SIGNED_OUT } from "../../src/client.ts";
import { DASHBOARD_URL, E2E_USER } from "../../src/environment.ts";
import { signedInBrowser, signIn } from "../../src/session.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { mailsTo, waitForMailMatching } from "../../src/mailpit.ts";

const CODE_MAIL = /^(\d{6}) ist dein Code$/;

/** Switches the code on or off on the account page, with the password. */
async function switchCode(page: Page, on: boolean) {
  await page.goto(`${DASHBOARD_URL}/account`);
  await page.getByRole("button", { name: on ? "Aktivieren" : "Abschalten" }).click();
  const dialog = page.getByRole("dialog", {
    name: on ? "Code per E-Mail aktivieren?" : "Code per E-Mail abschalten?",
  });
  await dialog.getByLabel("Aktuelles Passwort").fill("not the password");
  await dialog.getByRole("button", { name: on ? "Aktivieren" : "Abschalten" }).click();
  await expect(dialog.getByText("Das Passwort stimmt nicht.")).toBeVisible();
  await dialog.getByLabel("Aktuelles Passwort").fill(E2E_USER.password);
  await dialog.getByRole("button", { name: on ? "Aktivieren" : "Abschalten" }).click();
  await expect(
    page.getByText(on ? "Code per E-Mail aktiviert" : "Code per E-Mail abgeschaltet"),
  ).toBeVisible();
}

// Changes the one User, so it runs alone. Its own browsers keep the shared session untouched.
test("after the password, the code from the mail", async ({ browser }) => {
  const owner = await signedInBrowser(browser);
  // While it is off, the overview says so.
  await expect(owner.page.getByText("Zweiter Faktor ist aus")).toBeVisible();
  await switchCode(owner.page, true);
  await owner.page.goto(DASHBOARD_URL);
  await expect(owner.page.getByRole("heading", { level: 1 })).toHaveText("Übersicht");
  await expect(owner.page.getByText("Zweiter Faktor ist aus")).toHaveCount(0);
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
    await onEveryDevice(page, "dashboard-sign-in-code", "Code eingeben");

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
    await switchCode(owner.page, false);
    await owner.context.close();
  }
});
