import { S3Client } from "@aws-sdk/client-s3";
import type { StorageConfig } from "./config.ts";

export function createS3Client({
  endpoint,
  region,
  accessKeyId,
  secretAccessKey,
  forcePathStyle,
}: Omit<StorageConfig, "bucket">): S3Client {
  return new S3Client({
    endpoint,
    region,
    forcePathStyle,
    credentials: { accessKeyId, secretAccessKey },
    // By default the SDK signs a checksum of the (empty) body into presigned URLs, so every real
    // upload would fail, and expects checksums that S3-compatible storage does not send.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
    requestHandler: { connectionTimeout: 5_000, requestTimeout: 30_000 },
  });
}
