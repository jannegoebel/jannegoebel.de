import t from "tap";
import { buildTestApp } from "../../helpers/app.ts";
import { captureLogs } from "../../helpers/log-capture.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import { filesOf, insertReady, STORAGE_ENVIRONMENT, storedUpload } from "../../helpers/uploads.ts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const later = (ms: number) => new Date(Date.now() + ms);

async function setUp(test: Parameters<typeof buildTestApp>[0]) {
  const storage = fakeObjectStore();
  const { lines, logger } = captureLogs();
  const app = await buildTestApp(test, {
    objectStore: storage.store,
    environment: STORAGE_ENVIRONMENT,
    logger,
  });
  return { app, storage, lines, uploads: app.uploads };
}

t.test("a released upload is kept for 7 days, then its files and record go", async (t) => {
  const { app, storage, uploads, lines } = await setUp(t);
  const { id } = await insertReady(app, storage, { og: true });
  await uploads.sync("page:p1:draft", [id]);
  await uploads.dropRef("page:p1:draft");

  t.same(await uploads.cleanUp(later(6 * DAY)), { deleted: 0 }, "6 days later");
  t.equal(filesOf(storage, id).length, 4);

  t.same(await uploads.cleanUp(later(8 * DAY)), { deleted: 1 }, "8 days later");
  t.same(filesOf(storage, id), [], "original, variants and link preview are gone");
  t.equal(await storedUpload(app, id), null);
  t.match(
    lines.filter((line) => line.msg === "upload_deleted"),
    [{ upload: id, purpose: "image", usage: "released" }],
  );
});

t.test("an attached upload is never deleted, however old", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const { id } = await insertReady(app, storage, {
    createdAt: new Date(0),
    updatedAt: new Date(0),
  });
  await uploads.sync("page:p1:published", [id]);
  t.same(await uploads.cleanUp(later(365 * DAY)), { deleted: 0 });
  t.ok(await storedUpload(app, id));
});

t.test("one used again within the 7 days is kept", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const { id } = await insertReady(app, storage);
  await uploads.sync("page:p1:draft", [id]);
  await uploads.dropRef("page:p1:draft");
  await uploads.sync("page:p1:draft", [id]);
  t.same(await uploads.cleanUp(later(30 * DAY)), { deleted: 0 });
});

t.test("one never used goes a day after its last step, whatever its state", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const ready = await insertReady(app, storage);
  const pending = await insertReady(app, storage, { state: "pending", variants: [], color: null });
  const failed = await insertReady(app, storage, { state: "failed", failure: "processing_failed" });

  t.same(await uploads.cleanUp(later(23 * HOUR)), { deleted: 0 }, "23 hours later");
  t.same(await uploads.cleanUp(later(25 * HOUR)), { deleted: 3 }, "25 hours later");
  for (const { id } of [ready, pending, failed]) t.same(filesOf(storage, id), [], id);
});

t.test("a claimed upload can no longer be used", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const { id } = await insertReady(app, storage);
  // Deleting its first file fails, so it stays claimed.
  storage.fail(1);
  await t.rejects(uploads.cleanUp(later(2 * DAY)), { message: "1 of 1 uploads were not deleted" });
  t.equal((await storedUpload(app, id))?.disposing, true);

  await t.rejects(uploads.sync("page:p1:draft", [id]), { code: "upload_not_found" });
  t.match(await uploads.images([id]), new Map(), "nor is it shown as an image");
});

t.test("a failed deletion does not keep the others, and is tried again next time", async (t) => {
  const { app, storage, uploads, lines } = await setUp(t);
  const first = await insertReady(app, storage);
  const second = await insertReady(app, storage);
  storage.fail(1);

  await t.rejects(uploads.cleanUp(later(2 * DAY)), { message: "1 of 2 uploads were not deleted" });
  t.equal(lines.filter((line) => line.msg === "upload_deleted").length, 1);
  t.match(
    lines.filter((line) => line.msg === "upload_not_deleted"),
    [{ level: 40, err: { code: "storage_unavailable" } }],
  );

  // The next run finds the claimed one, even though it is no longer due by its dates.
  t.same(await uploads.cleanUp(), { deleted: 1 });
  for (const { id } of [first, second]) t.equal(await storedUpload(app, id), null);
});

t.test("a stale claim does not stop a fresh one", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const { id } = await insertReady(app, storage);
  // Claimed by an earlier run that stopped before deleting, and due again now.
  await app.mongo.database.collection("uploads").updateOne({}, { $set: { disposing: true } });
  t.same(await uploads.cleanUp(later(2 * DAY)), { deleted: 1 });
  t.equal(await storedUpload(app, id), null);
});
