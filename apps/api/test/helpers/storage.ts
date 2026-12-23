import { StorageError } from "../../src/storage/errors.ts";
import type { ObjectStore } from "../../src/storage/object-store.ts";

type StoredObject = { body: Uint8Array; contentType: string; cacheControl: string | null };

const UPLOAD_HOST = "https://s3.example.test";

/** What the bucket's policy makes public; see infrastructure/s3-init.sh. */
export const isPublicKey = (key: string) => key.endsWith(".webp") || key.endsWith(".jpg");

/**
 * Object storage in memory. `upload` plays the browser: it only accepts a `PUT` to a presigned URL
 * with the signed type and size, as S3 does. `fail` makes the next calls throw.
 */
export function fakeObjectStore() {
  const objects = new Map<string, StoredObject>();
  const presigned = new Map<string, { key: string; contentType: string; size: number }>();
  let failures = 0;
  let closed = false;

  function attempt() {
    if (failures === 0) return;
    failures -= 1;
    throw StorageError("storage_unavailable");
  }

  const store: ObjectStore = {
    presignPut: async (key, { contentType, size }) => {
      attempt();
      const url = `${UPLOAD_HOST}/${key}?signature=${presigned.size}`;
      presigned.set(url, { key, contentType, size });
      return { url, headers: { "content-type": contentType } };
    },
    head: async (key) => {
      attempt();
      const object = objects.get(key);
      return object ? { contentType: object.contentType, size: object.body.byteLength } : null;
    },
    get: async (key) => {
      attempt();
      return objects.get(key)?.body ?? null;
    },
    put: async (key, { body, contentType }) => {
      attempt();
      objects.set(key, { body, contentType, cacheControl: "public, max-age=31536000, immutable" });
    },
    delete: async (key) => {
      attempt();
      objects.delete(key);
    },
    close: () => {
      closed = true;
    },
  };

  return {
    store,
    objects,
    isClosed: () => closed,
    /** Makes the next `count` calls throw, like storage that is briefly unreachable. */
    fail: (count = 1) => {
      failures = count;
    },
    /** Uploads like a browser and returns the HTTP status S3 would answer. */
    upload: (url: string, body: Uint8Array, headers: { "content-type": string }) => {
      const signed = presigned.get(url);
      const accepted =
        signed !== undefined &&
        signed.contentType === headers["content-type"] &&
        signed.size === body.byteLength;
      if (!accepted) return 403;
      objects.set(signed.key, { body, contentType: signed.contentType, cacheControl: null });
      return 200;
    },
    /** Reads like a stranger with the URL would: only what the policy makes public. */
    readPublic: (key: string) => (isPublicKey(key) ? (objects.get(key)?.body ?? null) : null),
  };
}
