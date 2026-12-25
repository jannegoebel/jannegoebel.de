import sharp from "sharp";
import t from "tap";
import { createUploadsRepository } from "../../../src/modules/uploads/repository.ts";
import { createUploadsService } from "../../../src/modules/uploads/service.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import {
  filesOf,
  insertReady,
  STORAGE_ENVIRONMENT,
  storedUpload,
  TEST_PUBLIC_URL,
} from "../../helpers/uploads.ts";

async function setUp(test: Parameters<typeof buildTestApp>[0]) {
  const storage = fakeObjectStore();
  const app = await buildTestApp(test, {
    objectStore: storage.store,
    environment: STORAGE_ENVIRONMENT,
  });
  return { app, storage, uploads: app.uploads };
}

t.test("renders the variants again under new addresses and deletes the old ones", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const { id, upload } = await insertReady(app, storage);
  const before = (await uploads.images([id])).get(id)!;

  t.equal(await uploads.reprocess(id), "reprocessed");
  const after = (await uploads.images([id])).get(id)!;
  // The original is 1200 pixels wide: today's widths, never upscaled.
  t.same(
    after.variants.map(({ width }) => width),
    [480, 960, 1200],
  );
  t.not(after.url, before.url, "new addresses, since the old ones may be cached forever");
  t.notMatch(JSON.stringify(after), upload.variantToken);

  const files = filesOf(storage, id);
  t.equal(before.og, null, "made before link previews existed");
  t.equal(files.length, 5, "the original, three new variants and the link preview");
  t.notOk(
    files.some((key) => key.includes(upload.variantToken)),
    "the old variants are gone",
  );
  const largest = storage.readPublic(after.url.slice(TEST_PUBLIC_URL.length + 1))!;
  t.match(await sharp(largest).metadata(), { format: "webp", width: 1200 });
  t.match(after.og, /\/og-[0-9a-f]{32}\.jpg$/);
  const og = storage.readPublic(after.og!.slice(TEST_PUBLIC_URL.length + 1))!;
  t.match(await sharp(og).metadata(), { format: "jpeg", width: 1200, height: 630 });

  t.equal(await uploads.reprocess(id), "reprocessed");
  t.equal(filesOf(storage, id).length, 5, "the old link preview goes with the old variants");
});

t.test("skips what is not ready, being deleted or without its original", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const pending = await insertReady(app, storage, { state: "pending" });
  const disposing = await insertReady(app, storage, { disposing: true });
  const lost = await insertReady(app, storage);
  storage.objects.delete(`test/uploads/${lost.id}/original-${lost.upload.originalToken}`);

  for (const { id } of [pending, disposing, lost])
    t.equal(await uploads.reprocess(id), "skipped", id);
  await t.rejects(uploads.reprocess("0123456789abcdef01234567"), { code: "upload_not_found" });
});

t.test("an upload that changed meanwhile keeps its variants, and the new files go", async (t) => {
  const { app, storage } = await setUp(t);
  const { id, upload } = await insertReady(app, storage);
  const repository = createUploadsRepository(app.mongo.database);
  const raced = createUploadsService({
    repository: { ...repository, replaceVariants: async () => false },
    storage: app.storage,
    enqueue: async () => {},
    log: app.log,
  });

  t.equal(await raced.reprocess(id), "skipped");
  t.same(filesOf(storage, id).sort(), [
    `test/uploads/${id}/480-${upload.variantToken}.webp`,
    `test/uploads/${id}/960-${upload.variantToken}.webp`,
    `test/uploads/${id}/original-${upload.originalToken}`,
  ]);
  t.equal((await storedUpload(app, id))?.variantToken, upload.variantToken);
});

t.test("lists the ready uploads to reprocess, by purpose", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const ready = await insertReady(app, storage);
  await insertReady(app, storage, { state: "failed" });
  await insertReady(app, storage, { disposing: true });
  t.same(await uploads.readyIds(), [ready.id]);
  t.same(await uploads.readyIds("image"), [ready.id]);
});
