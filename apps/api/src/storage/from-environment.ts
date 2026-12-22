import type { Environment } from "../config/environment.ts";
import { storageConfig } from "./config.ts";
import type { ObjectStore } from "./object-store.ts";
import type { StorageOptions } from "./plugin.ts";
import { createS3ObjectStore } from "./s3-object-store.ts";

/** The storage plugin's options: S3 from the environment, unless the caller passes a store. */
export function storageFromEnvironment(
  environment: Environment,
  objectStore?: ObjectStore | null,
): StorageOptions {
  const config = storageConfig(environment);
  return {
    store: objectStore === undefined ? config && createS3ObjectStore(config) : objectStore,
    publicUrl: environment.S3_PUBLIC_URL,
    prefix: environment.S3_PREFIX,
  };
}
