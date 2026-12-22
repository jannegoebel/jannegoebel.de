import { expect, test } from "@playwright/test";
import { DASHBOARD_URL, E2E_USER } from "../../src/environment.ts";
import { onEveryDevice } from "../../src/devices.ts";
import { renewSharedSession, signedInBrowser } from "../../src/session.ts";

const ACCOUNT = `${DASHBOARD_URL}/account`;

test("the profile changes the name, and the language with it", async ({ page }) => {
  await page.goto(ACCOUNT);
  const name = page.getByLabel("Name", { exact: true });
  await expect(name).toHaveValue(E2E_USER.name);
  await expect(page.getByLabel("Username")).toBeDisabled();
  await expect(page.getByLabel("E-Mail")).toHaveValue(E2E_USER.email);

  await name.fill(" ");
  await page.getByRole("button", { name: "Profil speichern" }).click();
  await expect(page.getByText("Bitte ausfüllen.")).toBeVisible();

  await name.fill("Janne G.");
  await page.getByRole("button", { name: "Profil speichern" }).click();
  await expect(page.getByText("Profil gespeichert")).toBeVisible();
  await page.reload();
  await expect(name).toHaveValue("Janne G.");

  await name.fill(E2E_USER.name);
  await page.getByRole("button", { name: "Profil speichern" }).click();
  await expect(page.getByText("Profil gespeichert").first()).toBeVisible();
});

test("sessions end one by one, or all others at once", async ({ page, browser }) => {
  const phone = await signedInBrowser(browser);
  const laptop = await signedInBrowser(browser);
  try {
    await page.goto(ACCOUNT);
    await expect(page.getByText("Dieses Gerät")).toHaveCount(1);
    const ends = page.getByRole("button", { name: /^Session beenden: / });
    await expect(ends).not.toHaveCount(0);
    const before = await ends.count();

    await ends.first().click();
    await expect(page.getByText("Session beendet")).toBeVisible();
    await expect(ends).toHaveCount(before - 1);

    // "All others" asks first, and Cancel keeps them.
    await page.getByRole("button", { name: "Alle anderen beenden" }).click();
    const dialog = page.getByRole("dialog", { name: "Alle anderen Sessions beenden?" });
    await dialog.getByRole("button", { name: "Abbrechen" }).click();
    await expect(ends).toHaveCount(before - 1);
    await page.getByRole("button", { name: "Alle anderen beenden" }).click();
    await dialog.getByRole("button", { name: "Beenden" }).click();
    await expect(ends).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Alle anderen beenden" })).toHaveCount(0);

    // The other browsers are signed out as soon as they ask anything.
    for (const other of [phone, laptop]) {
      await other.page.goto(ACCOUNT);
      await expect(other.page).toHaveURL(/\/sign-in\?returnTo=%2Faccount/);
    }
  } finally {
    await phone.context.close();
    await laptop.context.close();
  }
});

test("a sign-in older than an hour is asked for again first", async ({ browser }) => {
  const { context, page } = await signedInBrowser(browser);
  try {
    // As if the page had been open for two hours.
    await page.route("**/internal/v1/me/sessions", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
      for (const session of body.data) if (session.current) session.signedInAt = twoHoursAgo;
      await route.fulfill({ response, json: body });
    });
    await page.goto(ACCOUNT);
    await page.getByRole("button", { name: "Passwort ändern" }).click();
    const dialog = page.getByRole("dialog", { name: "Noch einmal anmelden" });
    await expect(dialog).toBeVisible();
    await onEveryDevice(page, "dashboard-account-fresh-sign-in", "Noch einmal anmelden", {
      reload: false,
    });
    await expect(page.getByLabel("Aktuelles Passwort")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Neu anmelden" }).click();
    await expect(page).toHaveURL(`${DASHBOARD_URL}/sign-in?returnTo=%2Faccount`);
  } finally {
    await context.close();
  }
});

// Changing the password ends every other session, the shared one, too.
test("the password changes in a dialog", async ({ browser }) => {
  const newPassword = "another e2e password";
  const { context, page } = await signedInBrowser(browser);
  try {
    await page.goto(ACCOUNT);
    const change = async (current: string, next: string) => {
      await page.getByRole("main").getByRole("button", { name: "Passwort ändern" }).click();
      const dialog = page.getByRole("dialog", { name: "Passwort ändern" });
      await dialog.getByLabel("Aktuelles Passwort").fill(current);
      await dialog.getByLabel("Neues Passwort").fill(next);
      await dialog.getByRole("button", { name: "Passwort ändern" }).click();
      return dialog;
    };

    const wrong = await change("not the password", newPassword);
    await expect(wrong.getByText("Das Passwort stimmt nicht.")).toBeVisible();
    await onEveryDevice(page, "dashboard-account-password", "Das Passwort stimmt nicht.", {
      reload: false,
    });
    await wrong.getByRole("button", { name: "Abbrechen" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await change(E2E_USER.password, newPassword);
    await expect(page.getByText("Alle anderen Sessions sind beendet.")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // This session goes on; back to the old password for the tests after this one.
    await change(newPassword, E2E_USER.password);
    await expect(page.getByRole("dialog")).toHaveCount(0);
  } finally {
    await context.close();
    await renewSharedSession(browser);
  }
});
