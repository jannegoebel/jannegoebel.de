import { readFile } from "node:fs/promises";
import { expect, type APIRequestContext } from "@playwright/test";
import { API_URL, DASHBOARD_URL } from "./environment.ts";

/** A 1600 × 900 photo: variants 480, 960, 1440 and 1600. */
export const PHOTO = await readFile(new URL("../fixtures/photo.jpg", import.meta.url));
export const PHOTO_WIDTHS = [480, 960, 1440, 1600];

/**
 * Uploads the photo the way the dashboard does: announce, PUT to the bucket, complete, wait until
 * ready. Needs the signed-in User's request context; returns the upload's id.
 */
export async function uploadPhoto(
  request: APIRequestContext,
  purpose: "image" | "logo" | "profile-image" = "image",
): Promise<string> {
  const headers = { origin: DASHBOARD_URL };
  const announced = await request.post(`${API_URL}/internal/v1/uploads`, {
    headers,
    data: { purpose, contentType: "image/jpeg", size: PHOTO.byteLength },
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
  return upload.id;
}

/** Makes a newly uploaded photo the dev image, as the dashboard does. */
export async function setDevImage(request: APIRequestContext): Promise<string> {
  const id = await uploadPhoto(request);
  const set = await request.put(`${API_URL}/internal/v1/dev/image`, {
    headers: { origin: DASHBOARD_URL },
    data: { uploadId: id },
  });
  expect(set.status()).toBe(200);
  return id;
}
