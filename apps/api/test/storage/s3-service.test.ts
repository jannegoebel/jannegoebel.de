import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  PutBucketPolicyCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import t from "tap";
import type { StorageConfig } from "../../src/storage/config.ts";
import { createS3Client } from "../../src/storage/s3-client.ts";
import { createS3ObjectStore } from "../../src/storage/s3-object-store.ts";
import { TEST_S3 } from "../helpers/environment.ts";

// The S3 service from docker-compose.dev.yml (versitygw), with a bucket of this test's own that
// gets the CORS rule and policy of infrastructure/s3-init.sh. It proves what fakes cannot: that the
// service enforces the signature, and that only variants are public.
const DASHBOARD = "http://127.0.0.1:5110";
const config: StorageConfig = { ...TEST_S3, bucket: `test-${randomUUID()}`, forcePathStyle: true };
const admin = createS3Client(config);
const store = createS3ObjectStore(config);
const { bucket: Bucket } = config;

t.before(async () => {
  await admin.send(new CreateBucketCommand({ Bucket }));
  await admin.send(
    new PutBucketCorsCommand({
      Bucket,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: [DASHBOARD],
            AllowedMethods: ["PUT", "GET", "HEAD"],
            AllowedHeaders: ["*"],
            ExposeHeaders: ["ETag"],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    }),
  );
  await admin.send(
    new PutBucketPolicyCommand({
      Bucket,
      Policy: JSON.stringify({
        Version: "2012-10-17",
        Statement: [
          {
            Sid: "PublicVariants",
            Effect: "Allow",
            Principal: "*",
            Action: ["s3:GetObject"],
            Resource: [`arn:aws:s3:::${Bucket}/*.webp`],
          },
        ],
      }),
    }),
  );
});

t.teardown(async () => {
  const { Contents = [] } = await admin.send(new ListObjectsV2Command({ Bucket }));
  if (Contents.length > 0) {
    await admin.send(
      new DeleteObjectsCommand({
        Bucket,
        Delete: { Objects: Contents.map(({ Key }) => ({ Key })) },
      }),
    );
  }
  await admin.send(new DeleteBucketCommand({ Bucket }));
  admin.destroy();
  store.close?.();
});

const image = Buffer.alloc(1000, 7);
const anonymous = (key: string, init?: RequestInit) =>
  fetch(`${config.endpoint}/${Bucket}/${key}`, init);

async function upload(key: string, body: Buffer, contentType: string) {
  const { url } = await store.presignPut(key, {
    contentType: "image/jpeg",
    size: image.byteLength,
    expiresIn: 600,
  });
  return fetch(url, { method: "PUT", body, headers: { "content-type": contentType } });
}

t.test("a presigned PUT takes exactly the announced file", async (t) => {
  const accepted = await upload("test/uploads/a/original-x", image, "image/jpeg");
  t.equal(accepted.status, 200);
  t.same(await store.head("test/uploads/a/original-x"), { contentType: "image/jpeg", size: 1000 });
  t.same(await store.get("test/uploads/a/original-x"), new Uint8Array(image));

  const longer = await upload("test/uploads/b/original-x", Buffer.alloc(5000, 1), "image/jpeg");
  t.equal(longer.status, 403, "another size");
  const svg = await upload("test/uploads/c/original-x", image, "image/svg+xml");
  t.equal(svg.status, 403, "another type");
  t.equal(await store.head("test/uploads/b/original-x"), null);
  t.equal(await store.head("test/uploads/c/original-x"), null);
});

t.test("anyone may read variants, nobody originals or the listing", async (t) => {
  await store.put("test/uploads/a/480-x.webp", { body: image, contentType: "image/webp" });

  const variant = await anonymous("test/uploads/a/480-x.webp");
  t.equal(variant.status, 200);
  t.equal(variant.headers.get("content-type"), "image/webp");
  t.equal(variant.headers.get("cache-control"), "public, max-age=31536000, immutable");

  t.equal((await anonymous("test/uploads/a/original-x")).status, 403);
  t.equal((await fetch(`${config.endpoint}/${Bucket}?list-type=2`)).status, 403);
});

t.test("only the dashboard may upload from a browser", async (t) => {
  const preflight = (origin: string) =>
    anonymous("test/uploads/d/original-x", {
      method: "OPTIONS",
      headers: {
        Origin: origin,
        "Access-Control-Request-Method": "PUT",
        "Access-Control-Request-Headers": "content-type",
      },
    });

  const dashboard = await preflight(DASHBOARD);
  t.equal(dashboard.headers.get("access-control-allow-origin"), DASHBOARD);
  const other = await preflight("http://127.0.0.1:4310");
  t.equal(other.headers.get("access-control-allow-origin"), null);
});

t.test("missing objects are null, deleting twice is fine", async (t) => {
  t.equal(await store.get("test/uploads/none/original-x"), null);
  await store.delete("test/uploads/a/480-x.webp");
  await store.delete("test/uploads/a/480-x.webp");
  t.equal((await anonymous("test/uploads/a/480-x.webp")).status, 404);
});
