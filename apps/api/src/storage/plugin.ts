import fastifyPlugin from "fastify-plugin";
import { StorageError } from "./errors.ts";
import { createKeyBuilder } from "./keys.ts";
import type { ObjectStore } from "./object-store.ts";

/** How long a browser has to start an upload. */
export const UPLOAD_URL_SECONDS = 10 * 60;

/** Object storage by key relative to the prefix, i.e. `uploads/<id>/original-<random>`. */
export type StorageService = {
  presignUpload: (
    key: string,
    upload: { contentType: string; size: number },
  ) => ReturnType<ObjectStore["presignPut"]>;
  head: ObjectStore["head"];
  get: ObjectStore["get"];
  put: ObjectStore["put"];
  delete: ObjectStore["delete"];
  /** Where a public object (`.webp`) is read from. */
  publicUrl: (key: string) => string;
};

declare module "fastify" {
  interface FastifyInstance {
    storage: StorageService;
  }
}

export type StorageOptions = {
  /** Null when storage is not set up; using it then answers `storage_unavailable`. */
  store: ObjectStore | null;
  publicUrl: string | undefined;
  prefix: string | undefined;
};

export const storagePlugin = fastifyPlugin(
  async (app, { store, publicUrl, prefix }: StorageOptions) => {
    const ready = store && publicUrl && prefix ? { store, publicUrl } : null;
    const fullKey = createKeyBuilder(prefix ?? "unset");

    function available() {
      if (!ready) {
        throw StorageError("storage_unavailable", {
          cause: new Error("Storage is not set up; add the S3 variables"),
        });
      }
      return ready;
    }

    if (store) app.addHook("onClose", async () => store.close?.());
    if (!ready) app.log.warn("storage_not_set_up");

    app.decorate("storage", {
      presignUpload: async (key, upload) =>
        available().store.presignPut(fullKey(key), { ...upload, expiresIn: UPLOAD_URL_SECONDS }),
      head: async (key) => available().store.head(fullKey(key)),
      get: async (key) => available().store.get(fullKey(key)),
      put: async (key, object) => available().store.put(fullKey(key), object),
      delete: async (key) => available().store.delete(fullKey(key)),
      publicUrl: (key) => `${available().publicUrl}/${fullKey(key)}`,
    });
  },
  { name: "storage" },
);
