import { once } from "node:events";
import { createServer, type IncomingHttpHeaders, request } from "node:http";
import type { AddressInfo } from "node:net";
import { mock } from "node:test";
import t from "tap";
import { AppError } from "../../src/errors/app-error.ts";
import { createS3ObjectStore } from "../../src/storage/s3-object-store.ts";
import { captureLogs } from "../helpers/log-capture.ts";

type Recorded = { method: string; url: URL; headers: IncomingHttpHeaders; body: string };
type Teardown = { teardown: (fn: () => unknown) => void };
type Answer = { status?: number; headers?: Record<string, string>; body?: string };

const ACCESS_KEY = "AKTESTACCESSKEY";
const SECRET_KEY = "test-secret-access-key";
const KEY = "test/uploads/1/original-x";

/** An S3 endpoint on localhost that records requests, so tests see what goes over the wire. */
async function setUp(test: Teardown, answer: Answer = {}) {
  const requests: Recorded[] = [];
  const server = createServer(async (incoming, response) => {
    let body = "";
    for await (const chunk of incoming) body += chunk;
    requests.push({
      method: incoming.method ?? "",
      url: new URL(incoming.url ?? "", "http://localhost"),
      headers: incoming.headers,
      body,
    });
    response.writeHead(answer.status ?? 200, answer.headers).end(answer.body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const endpoint = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  const store = createS3ObjectStore({
    endpoint,
    region: "fsn1",
    bucket: "bucket",
    accessKeyId: ACCESS_KEY,
    secretAccessKey: SECRET_KEY,
    forcePathStyle: true,
  });
  test.teardown(() => {
    store.close?.();
    server.close();
    server.closeAllConnections();
  });
  return { store, requests };
}

t.test("presigns a PUT with type and size in the signature", async (t) => {
  const { store } = await setUp(t);
  const upload = await store.presignPut(KEY, {
    contentType: "image/png",
    size: 1234,
    expiresIn: 600,
  });
  const url = new URL(upload.url);

  t.equal(url.pathname, `/bucket/${KEY}`);
  t.equal(url.searchParams.get("X-Amz-Expires"), "600");
  t.equal(url.searchParams.get("X-Amz-SignedHeaders"), "content-length;content-type;host");
  t.same(upload.headers, { "content-type": "image/png" });
  t.notOk(
    [...url.searchParams.keys()].some((name) => name.toLowerCase().includes("checksum")),
    "no checksum of an empty body",
  );
  t.notMatch(upload.url, SECRET_KEY);
  t.notMatch(upload.url.toLowerCase(), "acl", "originals are not made public");
});

t.test("a different size or type gives a different signature", async (t) => {
  const { store } = await setUp(t);
  // Signatures contain the time; a fixed one leaves only type and size to differ.
  mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-22T12:00:00Z") });
  t.teardown(() => mock.timers.reset());
  const sign = async (contentType: string, size: number) =>
    new URL(
      (await store.presignPut(KEY, { contentType, size, expiresIn: 600 })).url,
    ).searchParams.get("X-Amz-Signature");

  const signature = await sign("image/png", 10);
  t.equal(await sign("image/png", 10), signature);
  t.not(await sign("image/png", 11), signature);
  t.not(await sign("image/jpeg", 10), signature);
});

t.test("head reads type and size", async (t) => {
  const { store, requests } = await setUp(t, {
    headers: { "content-type": "image/png", "content-length": "1234" },
  });
  t.same(await store.head(KEY), { contentType: "image/png", size: 1234 });
  t.match(requests[0], { method: "HEAD", url: { pathname: `/bucket/${KEY}` } });
});

t.test("an object of unknown size counts as empty, so it never passes a size check", async (t) => {
  const { store } = await setUp(t, { headers: { "content-type": "image/png" } });
  t.same(await store.head(KEY), { contentType: "image/png", size: 0 });
});

t.test("get reads an empty object", async (t) => {
  const { store } = await setUp(t);
  t.equal((await store.get(KEY))?.byteLength, 0);
});

t.test("a missing object is null", async (t) => {
  const head = await setUp(t, { status: 404 });
  t.equal(await head.store.head(KEY), null);

  const get = await setUp(t, {
    status: 404,
    headers: { "content-type": "application/xml" },
    body: "<Error><Code>NoSuchKey</Code><Message>gone</Message></Error>",
  });
  t.equal(await get.store.get(KEY), null);
});

t.test("a missing bucket is a failure, not a missing object", async (t) => {
  const { store } = await setUp(t, {
    status: 404,
    headers: { "content-type": "application/xml" },
    body: "<Error><Code>NoSuchBucket</Code><Message>gone</Message></Error>",
  });
  await t.rejects(store.get(KEY), { code: "storage_unavailable" });
});

t.test("get reads the content", async (t) => {
  const { store, requests } = await setUp(t, { body: "content" });
  t.equal(Buffer.from((await store.get(KEY)) ?? []).toString(), "content");
  t.match(requests[0], { method: "GET", url: { pathname: `/bucket/${KEY}` } });
});

t.test("put writes an object that may be cached forever, public by policy only", async (t) => {
  const { store, requests } = await setUp(t);
  await store.put(KEY, { body: Buffer.from("image"), contentType: "image/webp" });

  t.match(requests[0], {
    method: "PUT",
    url: { pathname: `/bucket/${KEY}` },
    headers: {
      "content-type": "image/webp",
      "content-length": "5",
      "cache-control": "public, max-age=31536000, immutable",
    },
    body: "image",
  });
  t.notOk("x-amz-acl" in requests[0]!.headers, "the bucket policy decides who may read");
});

t.test("delete removes the object", async (t) => {
  const { store, requests } = await setUp(t, { status: 204 });
  await store.delete(KEY);
  t.match(requests[0], { method: "DELETE", url: { pathname: `/bucket/${KEY}` } });
});

t.test("a rejected signature becomes storage_unavailable without any secret", async (t) => {
  const { store } = await setUp(t, {
    status: 403,
    headers: { "content-type": "application/xml" },
    body: `<Error><Code>SignatureDoesNotMatch</Code><AWSAccessKeyId>${ACCESS_KEY}</AWSAccessKeyId><StringToSign>signed-request</StringToSign></Error>`,
  });
  const error = await store.get(KEY).then(
    () => null,
    (reason: unknown) => reason,
  );

  t.ok(error instanceof AppError);
  t.match(error, {
    code: "storage_unavailable",
    statusCode: 503,
    cause: { message: "S3 get failed: SignatureDoesNotMatch", status: 403 },
  });

  const { lines, logger } = captureLogs();
  logger.error({ err: (error as AppError).cause }, "storage_unavailable");
  logger.error({ err: error }, "storage_unavailable");
  const logged = JSON.stringify(lines);
  for (const secret of [ACCESS_KEY, SECRET_KEY, "signed-request"]) t.notMatch(logged, secret);
});

t.test("every operation reports unreachable storage", async (t) => {
  const store = createS3ObjectStore({
    endpoint: "http://127.0.0.1:1",
    region: "fsn1",
    bucket: "bucket",
    accessKeyId: ACCESS_KEY,
    secretAccessKey: SECRET_KEY,
    forcePathStyle: true,
  });
  t.teardown(() => store.close?.());
  const unavailable = { code: "storage_unavailable" };

  await t.rejects(store.head(KEY), unavailable);
  await t.rejects(store.get(KEY), unavailable);
  await t.rejects(
    store.put(KEY, { body: Buffer.from("x"), contentType: "image/webp" }),
    unavailable,
  );
  await t.rejects(store.delete(KEY), unavailable);
});

t.test("a presigned URL carries an upload", async (t) => {
  const { store, requests } = await setUp(t);
  const body = Buffer.from("upload");
  const { url, headers } = await store.presignPut(KEY, {
    contentType: "image/png",
    size: body.byteLength,
    expiresIn: 600,
  });
  const upload = request(url, {
    method: "PUT",
    headers: { ...headers, "content-length": body.byteLength },
  });
  upload.end(body);
  const [response] = await once(upload, "response");
  response.resume();

  t.equal(response.statusCode, 200);
  t.match(requests[0], { method: "PUT", body: "upload", headers: { "content-type": "image/png" } });
});
