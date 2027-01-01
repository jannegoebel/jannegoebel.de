import { expect, type Page } from "@playwright/test";
import { API_URL, DASHBOARD_URL } from "./environment.ts";

const API = `${API_URL}/internal/v1`;

/** Asks the internal API as the signed-in User of the page; returns the `data` of its answer. */
export async function internalApi(
  page: Page,
  method: "get" | "post" | "put" | "patch" | "delete",
  path: string,
  data?: object,
) {
  const response = await page.request[method](`${API}${path}`, {
    headers: { origin: DASHBOARD_URL },
    data,
  });
  expect(response.ok(), `${method} ${path}: ${await response.text()}`).toBe(true);
  return (await response.json()).data;
}

/** Deletes everything a module lists, so the tests after it find it empty. */
export async function emptyModule(
  page: Page,
  path: "/resume" | "/contact-methods" | "/profile-images" | "/landmarks",
): Promise<void> {
  await page.context().setOffline(false);
  for (const { id } of await internalApi(page, "get", path)) {
    await internalApi(page, "delete", `${path}/${id}`);
  }
}

/** The same for the quiz, which lists its questions one page at a time. */
export async function emptyQuiz(page: Page): Promise<void> {
  await page.context().setOffline(false);
  const { questions, next } = await internalApi(page, "get", "/quiz/questions?limit=100");
  for (const { id } of questions) await internalApi(page, "delete", `/quiz/questions/${id}`);
  if (next) await emptyQuiz(page);
}
