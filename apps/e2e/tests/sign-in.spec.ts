import { expect, type Page, test } from "@playwright/test";
import { ownClientIp, SIGNED_OUT } from "../src/client.ts";
import { DASHBOARD_URL, E2E_USER } from "../src/environment.ts";

async function signIn(page: Page, identifier: string, password: string) {
  await page.getByLabel("Username oder E-Mail").fill(identifier);
  await page.getByLabel("Passwort").fill(password);
  await page.getByRole("button", { name: "Anmelden" }).click();
}

test.describe("signed out", () => {
  test.use(SIGNED_OUT);
  test.beforeEach(({ page }) => ownClientIp(page));

  test("a page of the app leads to the sign-in and back to it", async ({ page }) => {
    await page.goto(`${DASHBOARD_URL}/?from=e2e`);
    await expect(page).toHaveURL(`${DASHBOARD_URL}/sign-in?returnTo=%2F%3Ffrom%3De2e`);
    await signIn(page, E2E_USER.email, E2E_USER.password);
    await expect(page).toHaveURL(`${DASHBOARD_URL}/?from=e2e`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Übersicht");
  });

  test("goes nowhere but the dashboard afterwards", async ({ page }) => {
    for (const returnTo of ["//evil.example/", "https://evil.example/", "/\\evil.example"]) {
      await page.goto(`${DASHBOARD_URL}/sign-in?returnTo=${encodeURIComponent(returnTo)}`);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Anmelden");
    }
    await signIn(page, E2E_USER.username, E2E_USER.password);
    await expect(page).toHaveURL(`${DASHBOARD_URL}/`);
  });

  test("says what is wrong, without telling which", async ({ page }) => {
    await page.goto(`${DASHBOARD_URL}/sign-in`);
    await page.getByRole("button", { name: "Anmelden" }).click();
    await expect(page.getByText("Bitte ausfüllen.")).toHaveCount(2);

    await signIn(page, E2E_USER.username, "not the password");
    await expect(page.getByRole("alert")).toHaveText(
      "Username, E-Mail oder Passwort stimmen nicht.",
    );
    await signIn(page, "nobody", E2E_USER.password);
    await expect(page.getByRole("alert")).toHaveText(
      "Username, E-Mail oder Passwort stimmen nicht.",
    );
    await expect(page).toHaveURL(`${DASHBOARD_URL}/sign-in`);
  });

  test("counts down after too many tries", async ({ page }) => {
    await page.goto(`${DASHBOARD_URL}/sign-in`);
    // Five a minute per IP; the sixth answers with the time to wait.
    for (let attempt = 0; attempt < 6; attempt++) {
      const answered = page.waitForResponse((response) =>
        response.url().endsWith("/sign-in/username"),
      );
      await signIn(page, E2E_USER.username, "not the password");
      await answered;
    }
    await expect(page.getByRole("button", { name: /^Anmelden in \d+ s$/ })).toBeDisabled();
  });

  test("the setup is closed once the User exists", async ({ page }) => {
    await page.goto(`${DASHBOARD_URL}/setup`);
    await expect(page).toHaveURL(`${DASHBOARD_URL}/sign-in`);
  });
});

test("signed in, the sign-in page leads on to the app", async ({ page }) => {
  await page.goto(`${DASHBOARD_URL}/sign-in`);
  await expect(page).toHaveURL(`${DASHBOARD_URL}/`);
});
