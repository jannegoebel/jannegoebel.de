import { readFile } from "node:fs/promises";
import { expect, type APIRequestContext } from "@playwright/test";
import { API_URL, DASHBOARD_URL } from "./environment.ts";

/** A 1600 × 900 photo: variants 480, 960, 1440 and 1600. */
export const PHOTO = await readFile(new URL("../fixtures/photo.jpg", import.meta.url));
export const PHOTO_WIDTHS = [480, 960, 1440, 1600];

/**
 * Makes the photo the dev image the way the dashboard does: announce, PUT to the bucket,
 * complete, wait until ready, set. Needs the signed-in User's request context.
 */
export async function setDevImage(request: APIRequestContext): Promise<string> {
  const headers = { origin: DASHBOARD_URL };
  const announced = await request.post(`${API_URL}/internal/v1/uploads`, {
    headers,
    data: { purpose: "image", contentType: "image/jpeg", size: PHOTO.byteLength },
  });
  expect(announced.status()).toBe(200);
  const { upload, url, contentType } = (await announced.json()).data;
  const put = await request.put(url, { data: PHOTO, headers: { "content-type": contentType } });
  expect(put.status()).toBe(200);
  await request.post(`${API_URL}/internal/v1/uploads/${upload.id}/complete`, { headers });

  await expect
    .poll(
      async () =>
        (await (await request.get(`${API_URL}/internal/v1/uploads/${upload.id}`)).json()).data
          .state,
      {
        timeout: 20_000,
      },
    )
    .toBe("ready");
  const set = await request.put(`${API_URL}/internal/v1/dev/image`, {
    headers,
    data: { uploadId: upload.id },
  });
  expect(set.status()).toBe(200);
  return upload.id;
}
