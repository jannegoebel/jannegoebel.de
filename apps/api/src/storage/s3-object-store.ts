import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { StorageConfig } from "./config.ts";
import { StorageError } from "./errors.ts";
import type { ObjectStore } from "./object-store.ts";
import { createS3Client } from "./s3-client.ts";

/** Keys are never reused, so an object never changes. */
const IMMUTABLE = "public, max-age=31536000, immutable";

function isMissing(error: unknown): boolean {
  return (
    error instanceof S3ServiceException && (error.name === "NotFound" || error.name === "NoSuchKey")
  );
}

/**
 * Keeps only what is safe to log: S3 answers a rejected signature with the access key and the
 * signed request, and the SDK puts both on the error.
 */
function unavailable(operation: string, error: unknown) {
  const { name, $metadata } = Object(error) as {
    name?: string;
    $metadata?: { httpStatusCode?: number; requestId?: string };
  };
  const cause = Object.assign(new Error(`S3 ${operation} failed: ${name}`), {
    status: $metadata?.httpStatusCode,
    s3RequestId: $metadata?.requestId,
  });
  return StorageError("storage_unavailable", { cause });
}

export function createS3ObjectStore(config: StorageConfig): ObjectStore {
  const client = createS3Client(config);
  const { bucket: Bucket } = config;

  async function call<Result>(operation: string, run: () => Promise<Result>): Promise<Result> {
    try {
      return await run();
    } catch (error) {
      throw unavailable(operation, error);
    }
  }

  /** Like `call`, with null for an object that does not exist. */
  async function find<Result>(operation: string, run: () => Promise<Result>) {
    return call(operation, async () => {
      try {
        return await run();
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    });
  }

  return {
    presignPut: (key, { contentType, size, expiresIn }) =>
      call("presign", async () => ({
        url: await getSignedUrl(
          client,
          new PutObjectCommand({ Bucket, Key: key, ContentType: contentType, ContentLength: size }),
          // Unsigned headers could be anything; signing both makes S3 enforce type and size.
          { expiresIn, signableHeaders: new Set(["content-type", "content-length", "host"]) },
        ),
        headers: { "content-type": contentType },
      })),

    head: (key) =>
      find("head", async () => {
        const object = await client.send(new HeadObjectCommand({ Bucket, Key: key }));
        return { contentType: object.ContentType, size: object.ContentLength ?? 0 };
      }),

    get: (key) =>
      find("get", async () => {
        const object = await client.send(new GetObjectCommand({ Bucket, Key: key }));
        // Every successful answer has a body, an empty one included.
        return object.Body!.transformToByteArray();
      }),

    put: (key, { body, contentType }) =>
      call("put", async () => {
        await client.send(
          new PutObjectCommand({
            Bucket,
            Key: key,
            Body: body,
            ContentType: contentType,
            CacheControl: IMMUTABLE,
          }),
        );
      }),

    delete: (key) =>
      call("delete", async () => {
        await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
      }),

    close: () => client.destroy(),
  };
}
