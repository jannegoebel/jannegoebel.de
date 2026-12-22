import Fastify from "fastify";
import t from "tap";
import { createApplication } from "../../src/app.ts";
import { storagePlugin, type StorageOptions } from "../../src/storage/plugin.ts";
import { buildTestApp } from "../helpers/app.ts";
import { testEnvironment } from "../helpers/environment.ts";
import { captureLogs } from "../helpers/log-capture.ts";
import { fakeObjectStore } from "../helpers/storage.ts";

const PNG = { contentType: "image/png", size: 5 };
const body = Buffer.from("image");
const PUBLIC_URL = "http://127.0.0.1:9118/jannegoebel";

async function setUp(options: StorageOptions) {
  const { lines, logger } = captureLogs();
  const app = Fastify({ loggerInstance: logger });
  await app.register(storagePlugin, options);
  return { app, lines };
}

t.test("uploads, reads, writes and deletes below the prefix", async (t) => {
  const fake = fakeObjectStore();
  const { app, lines } = await setUp({ store: fake.store, publicUrl: PUBLIC_URL, prefix: "test" });
  const { storage } = app;
  t.same(lines, [], "nothing to warn about");

  const { url, headers } = await storage.presignUpload("uploads/1/original-x", PNG);
  t.equal(await storage.head("uploads/1/original-x"), null, "nothing before the upload");
  t.equal(fake.upload(url, body, headers), 200);
  t.same(await storage.head("uploads/1/original-x"), PNG);
  t.same(await storage.get("uploads/1/original-x"), body);

  await storage.put("uploads/1/480-x.webp", { body, contentType: "image/webp" });
  t.same([...fake.objects.keys()], ["test/uploads/1/original-x", "test/uploads/1/480-x.webp"]);
  t.equal(fake.readPublic("test/uploads/1/original-x"), null, "the original stays private");
  t.same(fake.readPublic("test/uploads/1/480-x.webp"), body);
  t.equal(storage.publicUrl("uploads/1/480-x.webp"), `${PUBLIC_URL}/test/uploads/1/480-x.webp`);

  await storage.delete("uploads/1/original-x");
  await storage.delete("uploads/1/original-x");
  t.equal(await storage.get("uploads/1/original-x"), null);
  await app.close();
  t.ok(fake.isClosed());
});

t.test("rejects keys outside the prefix in every operation", async (t) => {
  const { app } = await setUp({
    store: fakeObjectStore().store,
    publicUrl: PUBLIC_URL,
    prefix: "test",
  });
  const invalid = { message: /Invalid storage key/ };

  await t.rejects(app.storage.presignUpload("../x", PNG), invalid);
  await t.rejects(app.storage.head("../x"), invalid);
  await t.rejects(app.storage.get("../x"), invalid);
  await t.rejects(app.storage.put("../x", { body, contentType: "image/webp" }), invalid);
  await t.rejects(app.storage.delete("../x"), invalid);
  t.throws(() => app.storage.publicUrl("../x"), invalid);
});

t.test("answers storage_unavailable while storage is not set up", async (t) => {
  const { app, lines } = await setUp({ store: null, publicUrl: undefined, prefix: undefined });
  const unavailable = { code: "storage_unavailable", statusCode: 503 };

  t.match(lines, [{ level: 40, msg: "storage_not_set_up" }]);
  await t.rejects(app.storage.presignUpload("a", PNG), unavailable);
  await t.rejects(app.storage.head("a"), unavailable);
  await t.rejects(app.storage.get("a"), unavailable);
  await t.rejects(app.storage.put("a", { body, contentType: "image/webp" }), unavailable);
  await t.rejects(app.storage.delete("a"), unavailable);
  t.throws(() => app.storage.publicUrl("a"), unavailable);
  await app.close();
});

t.test("the fake rejects what S3 would reject", async (t) => {
  const fake = fakeObjectStore();
  const { url, headers } = await fake.store.presignPut("k", { ...PNG, expiresIn: 600 });

  t.equal(fake.upload(url, Buffer.from("too long"), headers), 403, "other size");
  t.equal(fake.upload(url, body, { "content-type": "text/html" }), 403, "other type");
  t.equal(fake.upload(`${url}x`, body, headers), 403, "other URL");
  t.equal(fake.objects.size, 0);

  fake.fail();
  await t.rejects(fake.store.head("k"), { code: "storage_unavailable" });
  t.equal(await fake.store.head("k"), null, "reachable again");
});

t.test("the application provides storage", async (t) => {
  const fake = fakeObjectStore();
  const app = await buildTestApp(t, {
    objectStore: fake.store,
    environment: { S3_PUBLIC_URL: PUBLIC_URL, S3_PREFIX: "test" },
  });
  await app.storage.put("uploads/1/480-x.webp", { body, contentType: "image/webp" });
  t.ok(fake.objects.has("test/uploads/1/480-x.webp"));
});

t.test(
  "the application uses S3 when the variables are set, and nothing without them",
  async (t) => {
    const s3 = {
      S3_ENDPOINT: "http://127.0.0.1:9118",
      S3_REGION: "us-east-1",
      S3_BUCKET: "jannegoebel",
      S3_ACCESS_KEY_ID: "access-key",
      S3_SECRET_ACCESS_KEY: "secret-key",
      S3_PUBLIC_URL: PUBLIC_URL,
      S3_PREFIX: "test",
    };
    const build = async (environment: Parameters<typeof testEnvironment>[0]) => {
      const app = await createApplication({
        environment: testEnvironment(environment),
        logger: captureLogs().logger,
        connectInfrastructure: false,
      });
      t.teardown(() => app.close());
      return app;
    };

    const pathStyle = await build({ ...s3, S3_FORCE_PATH_STYLE: true });
    const local = new URL((await pathStyle.storage.presignUpload("uploads/1/original-x", PNG)).url);
    t.equal(local.host, "127.0.0.1:9118");
    t.equal(local.pathname, "/jannegoebel/test/uploads/1/original-x");

    const hosted = await build({ ...s3, S3_ENDPOINT: "https://fsn1.example.test" });
    const remote = new URL((await hosted.storage.presignUpload("uploads/1/original-x", PNG)).url);
    t.equal(remote.host, "jannegoebel.fsn1.example.test");
    t.equal(remote.pathname, "/test/uploads/1/original-x");

    const without = await build({});
    await t.rejects(without.storage.head("a"), { code: "storage_unavailable" });
  },
);
