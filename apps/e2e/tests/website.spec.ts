import { expect, test } from "@playwright/test";
import { E2E_BIRTH_DATE, WEBSITE_URL } from "../src/environment.ts";

test("switches between German and English on the same page", async ({ page }) => {
  await page.goto(WEBSITE_URL);
  const html = page.locator("html");
  await expect(html).toHaveAttribute("lang", "de");

  await page.getByRole("link", { name: "Zu Englisch wechseln" }).click();
  await expect(page).toHaveURL(`${WEBSITE_URL}/en`);
  await expect(html).toHaveAttribute("lang", "en");
  await expect(page.getByRole("link", { name: "Resume" })).toBeVisible();

  await page.getByRole("link", { name: "Switch to German" }).click();
  await expect(page).toHaveURL(`${WEBSITE_URL}/`);
  await expect(html).toHaveAttribute("lang", "de");
});

test("Home knows the age from the birth date, in Berlin", async ({ page }) => {
  const age = () => {
    const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
      new Date(),
    );
    const years = Number(today.slice(0, 4)) - Number(E2E_BIRTH_DATE.slice(0, 4));
    return today.slice(4) < E2E_BIRTH_DATE.slice(4) ? years - 1 : years;
  };
  await page.goto(WEBSITE_URL);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Janne Göbel.");
  await expect(page.getByText(`${age()} Jahre.`, { exact: true })).toBeVisible();
  // The day itself is nowhere in the page.
  expect(await page.content()).not.toContain(E2E_BIRTH_DATE);
  // The only way to the quiz, unannounced.
  await expect(page.getByRole("main").getByRole("link", { name: "Janne" })).toHaveAttribute(
    "href",
    "/wer-hat-gefragt",
  );
  await page.goto(`${WEBSITE_URL}/en`);
  await expect(page.getByText(`${age()} years.`, { exact: true })).toBeVisible();
});

test("keeps the chosen theme, also in the other language", async ({ page }) => {
  await page.goto(WEBSITE_URL);
  const html = page.locator("html");
  await expect(html).not.toContainClass("dark");

  await page.getByRole("button", { name: "Hell" }).click();
  await expect(html).toContainClass("dark");
  await expect(page.getByRole("button", { name: "Dunkel" })).toBeVisible();

  await page.reload();
  await expect(html).toContainClass("dark");
  await page.goto(`${WEBSITE_URL}/en`);
  await expect(html).toContainClass("dark");
});

test("answers unknown addresses with 404 in their language", async ({ page }) => {
  for (const [path, title, home] of [
    ["/gibt-es-nicht", "Seite nicht gefunden", "/"],
    ["/en/missing", "Page not found", "/en"],
  ] as const) {
    const response = await page.goto(WEBSITE_URL + path);
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
    await page.getByRole("main").getByRole("link").click();
    await expect(page).toHaveURL(WEBSITE_URL + home);
  }
});

test("does not serve the development pages", async ({ request }) => {
  for (const path of ["/dev/status", "/dev/tokens"])
    expect((await request.get(WEBSITE_URL + path)).status()).toBe(404);
});

test("empties its cache only for the API's worker", async ({ request }) => {
  const unsigned = await request.post(`${WEBSITE_URL}/purge`);
  expect(unsigned.status()).toBe(401);
  const forged = await request.post(`${WEBSITE_URL}/purge`, {
    headers: { "x-purge-timestamp": String(Date.now()), "x-purge-signature": "0".repeat(64) },
  });
  expect(forged.status()).toBe(401);
  expect(forged.headers()["cache-control"]).toBe("no-store");
});
