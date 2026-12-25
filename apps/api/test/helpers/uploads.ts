import { randomBytes } from "node:crypto";
import { ObjectId } from "mongodb";
import sharp from "sharp";
import type { UploadDocument } from "../../src/modules/uploads/schemas.ts";
import type { Application } from "../../src/app.ts";
import type { Upload } from "../../src/modules/uploads/schemas.ts";
import { DASHBOARD_ORIGIN } from "./auth.ts";
import type { fakeObjectStore } from "./storage.ts";

export type Cookie = string | undefined;
type Storage = ReturnType<typeof fakeObjectStore>;

/** Where S3 would serve public objects in the tests. */
export const TEST_PUBLIC_URL = "https://s3.example.test/jannegoebel";
export const STORAGE_ENVIRONMENT = { S3_PUBLIC_URL: TEST_PUBLIC_URL, S3_PREFIX: "test" };

const headersFor = (cookie: Cookie) => ({
  ...(cookie && { cookie }),
  origin: DASHBOARD_ORIGIN,
});

export function postUpload(app: Application, cookie: Cookie, payload: object) {
  return app.inject({
    method: "POST",
    url: "/internal/v1/uploads",
    headers: headersFor(cookie),
    payload,
  });
}

export function postComplete(app: Application, cookie: Cookie, id: string) {
  return app.inject({
    method: "POST",
    url: `/internal/v1/uploads/${id}/complete`,
    headers: headersFor(cookie),
  });
}

export function getUpload(app: Application, cookie: Cookie, id: string) {
  return app.inject({ url: `/internal/v1/uploads/${id}`, headers: headersFor(cookie) });
}

/** Announces an image and PUTs it to the fake like the browser, without completing it. */
export async function putImage(
  app: Application,
  cookie: Cookie,
  storage: Storage,
  file: Uint8Array,
  contentType = "image/jpeg",
): Promise<Upload> {
  const response = await postUpload(app, cookie, {
    purpose: "image",
    contentType,
    size: file.byteLength,
  });
  if (response.statusCode !== 200) throw new Error(`Announcing answered ${response.statusCode}`);
  const { upload, url, contentType: header } = response.json().data;
  const status = storage.upload(url, file, { "content-type": header });
  if (status !== 200) throw new Error(`The fake storage answered ${status}`);
  return upload;
}

/** Polls like the dashboard until the upload is ready or failed. */
export async function waitForUpload(
  app: Application,
  cookie: Cookie,
  id: string,
  timeoutMs = 15_000,
) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const upload: Upload = (await getUpload(app, cookie, id)).json().data;
    if (upload.state === "ready" || upload.state === "failed") return upload;
    if (Date.now() > deadline) throw new Error(`Upload is still ${upload.state}`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

/** A plain image of one color, as sharp builds it before encoding. */
export const solid = (width: number, height: number, background = "#d13a3e") =>
  sharp({ create: { width, height, channels: 3, background } });

/**
 * A ready upload straight in the database and the fake, as the worker leaves it: an original and
 * two variants under the test prefix. Quicker than rendering, for tests about what follows.
 */
export async function insertReady(
  app: Application,
  storage: Storage,
  changes: Partial<UploadDocument> = {},
) {
  const now = new Date();
  const upload: UploadDocument = {
    _id: new ObjectId(),
    purpose: "image",
    contentType: "image/jpeg",
    size: 100,
    originalToken: randomBytes(16).toString("hex"),
    variantToken: randomBytes(16).toString("hex"),
    state: "ready",
    failure: null,
    variants: [
      { width: 480, height: 270 },
      { width: 960, height: 540 },
    ],
    color: "#336699",
    refs: [],
    usage: "unattached",
    releasedAt: null,
    createdAt: now,
    updatedAt: now,
    ...changes,
  };
  await app.mongo.database.collection<UploadDocument>("uploads").insertOne(upload);
  const id = upload._id.toHexString();
  const file = { contentType: "image/jpeg", cacheControl: null };
  storage.objects.set(`test/uploads/${id}/original-${upload.originalToken}`, {
    ...file,
    body: await solid(1200, 600).jpeg().toBuffer(),
  });
  for (const { width } of upload.variants) {
    storage.objects.set(`test/uploads/${id}/${width}-${upload.variantToken}.webp`, {
      body: new Uint8Array(10),
      contentType: "image/webp",
      cacheControl: "public, max-age=31536000, immutable",
    });
  }
  if (upload.og) {
    storage.objects.set(`test/uploads/${id}/og-${upload.variantToken}.jpg`, {
      body: new Uint8Array(10),
      contentType: "image/jpeg",
      cacheControl: "public, max-age=31536000, immutable",
    });
  }
  return { id, upload };
}

/** The stored upload, as the database has it now. */
export const storedUpload = (app: Application, id: string) =>
  app.mongo.database.collection<UploadDocument>("uploads").findOne({ _id: new ObjectId(id) });

/** The keys an upload has in the fake. */
export const filesOf = (storage: Storage, id: string) =>
  [...storage.objects.keys()].filter((key) => key.startsWith(`test/uploads/${id}/`));
