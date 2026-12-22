import { expect, test as setup } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { onEveryDevice } from "../src/devices.ts";
import { API_LOG, DASHBOARD_URL, E2E_USER, SIGNED_IN } from "../src/environment.ts";
import { waitForMailTo } from "../src/mailpit.ts";

/** The setup code the API wrote to its log when it started on the fresh database. */
async function setupCode(): Promise<string> {
  let code: string | undefined;
  await expect
    .poll(
      async () => {
        const log = await readFile(API_LOG, "utf8").catch(() => "");
        const line = log.split("\n").find((entry) => entry.includes('"setup_open"'));
        return (code = line && (JSON.parse(line) as { setupCode: string }).setupCode);
      },
      { message: "the setup code in the API's log" },
    )
    .toBeDefined();
  return code!;
}

// The setup pages can be seen once only: afterwards the setup is closed. So this looks at each of
// them on every device and in both themes on the way.
setup("sets the User up through the pages and signs in", async ({ page }) => {
  await page.goto(DASHBOARD_URL);
  await expect(page).toHaveURL(`${DASHBOARD_URL}/setup`);
  await onEveryDevice(page, "dashboard-setup-code", "Dashboard einrichten");

  const code = page.getByLabel("Setup-Code");
  await code.fill("AAAA-AAAA");
  await page.getByRole("button", { name: "Weiter" }).click();
  await expect(page.getByText("Dieser Code stimmt nicht. Der neueste steht im Log.")).toBeVisible();
  // Case, dash and spaces do not matter.
  await code.fill((await setupCode()).toLowerCase().replace("-", " "));
  await page.getByRole("button", { name: "Weiter" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Konto anlegen");
  await onEveryDevice(page, "dashboard-setup-account", "Konto anlegen", { reload: false });
  await page.getByLabel("Name", { exact: true }).fill(E2E_USER.name);
  await page.getByLabel("Username").fill(E2E_USER.username);
  await page.getByLabel("E-Mail", { exact: true }).fill(E2E_USER.email);
  await page.getByLabel("Passwort", { exact: true }).fill("too short");
  await page.getByRole("button", { name: "Konto anlegen" }).click();
  await expect(page.getByText("Das ist zu kurz.")).toBeVisible();
  await page.getByLabel("Passwort", { exact: true }).fill(E2E_USER.password);
  // The browser speaks German, and so does the account.
  await expect(page.getByLabel("Sprache")).toHaveText(/Deutsch/);
  await page.getByRole("button", { name: "Konto anlegen" }).click();

  await expect(page).toHaveURL(`${DASHBOARD_URL}/check-mail?for=verify`);
  await expect(page.getByText(`unterwegs an ${E2E_USER.email}`, { exact: false })).toBeVisible();
  await onEveryDevice(page, "dashboard-check-mail-verify", "Prüfe dein Postfach");

  // The link from the mail, and the password to go with it.
  const mail = await waitForMailTo(E2E_USER.email);
  const link = mail.text.match(/https?:\/\/\S+\/verify-email#token=[\w.-]+/)![0];
  await page.goto(link);
  await expect(page).toHaveURL(`${DASHBOARD_URL}/verify-email`);
  await onEveryDevice(page, "dashboard-verify-email", "E-Mail bestätigen", { reload: false });
  await page.getByLabel("Passwort", { exact: true }).fill("not the password");
  await page.getByRole("button", { name: "Bestätigen und anmelden" }).click();
  await expect(
    page.getByText("Prüfe dein Passwort oder fordere einen neuen Link an.", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Passwort", { exact: true }).fill(E2E_USER.password);
  await page.getByRole("button", { name: "Bestätigen und anmelden" }).click();

  await expect(page).toHaveURL(`${DASHBOARD_URL}/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Übersicht");
  await page.context().storageState({ path: SIGNED_IN });
});
