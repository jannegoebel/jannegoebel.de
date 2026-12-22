import { expect, test as setup } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { API_LOG, API_URL, DASHBOARD_URL, E2E_USER, SIGNED_IN } from "../src/environment.ts";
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

// Through the API for now; D2 brings the setup pages, and then this goes through them.
setup("sets the User up and signs in", async ({ page, request }) => {
  const { password, ...profile } = E2E_USER;
  const setup = await request.post(`${API_URL}/internal/v1/setup`, {
    data: { code: await setupCode(), password, ...profile },
  });
  expect(setup.ok(), await setup.text()).toBe(true);

  const verification = await waitForMailTo(E2E_USER.email);
  const token = verification.text.match(/#token=([\w.-]+)/)?.[1];
  const confirmed = await request.post(`${API_URL}/internal/v1/email-verification`, {
    data: { token, password },
  });
  expect(confirmed.ok(), await confirmed.text()).toBe(true);

  // The app sends whoever is not signed in to the sign-in page and back afterwards.
  await page.goto(DASHBOARD_URL);
  await expect(page).toHaveURL(`${DASHBOARD_URL}/sign-in?returnTo=%2F`);
  await page.getByLabel("Username oder E-Mail").fill(E2E_USER.username);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
  await expect(page).toHaveURL(`${DASHBOARD_URL}/`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Übersicht");

  await page.context().storageState({ path: SIGNED_IN });
});
