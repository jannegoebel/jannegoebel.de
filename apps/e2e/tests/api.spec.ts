import { expect, test } from "@playwright/test";
import { API_URL } from "../src/environment.ts";

test("is healthy and tells its version", async ({ request }) => {
  expect((await request.get(`${API_URL}/health`)).status()).toBe(200);
  const status = await request.get(`${API_URL}/public/v1/status`);
  expect(await status.json()).toMatchObject({ ok: true, data: { version: expect.any(String) } });
});
