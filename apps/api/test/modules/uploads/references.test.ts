import t from "tap";
import { buildTestApp } from "../../helpers/app.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import { insertReady, STORAGE_ENVIRONMENT, storedUpload } from "../../helpers/uploads.ts";

async function setUp(test: Parameters<typeof buildTestApp>[0]) {
  const storage = fakeObjectStore();
  const app = await buildTestApp(test, {
    objectStore: storage.store,
    environment: STORAGE_ENVIRONMENT,
  });
  return { app, storage, uploads: app.uploads };
}

const usageOf = async (app: Awaited<ReturnType<typeof setUp>>["app"], id: string) => {
  const upload = await storedUpload(app, id);
  return { usage: upload?.usage, refs: upload?.refs, released: upload?.releasedAt instanceof Date };
};

t.test("an image in the draft and a version stays attached until both let go", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const { id } = await insertReady(app, storage);

  await uploads.sync("page:p1:draft", [id]);
  await uploads.sync("page-version:v1", [id]);
  t.same(await usageOf(app, id), {
    usage: "attached",
    refs: ["page:p1:draft", "page-version:v1"],
    released: false,
  });

  await uploads.sync("page:p1:draft", []);
  t.same(await usageOf(app, id), { usage: "attached", refs: ["page-version:v1"], released: false });

  await uploads.dropRef("page-version:v1");
  t.same(await usageOf(app, id), { usage: "released", refs: [], released: true });
});

t.test("syncing replaces what a reference uses", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const first = await insertReady(app, storage);
  const second = await insertReady(app, storage);

  await uploads.sync("page:p1:draft", [first.id, first.id]);
  t.same((await usageOf(app, first.id)).refs, ["page:p1:draft"], "an id twice counts once");
  await uploads.sync("page:p1:draft", [second.id]);
  t.match(await usageOf(app, first.id), { usage: "released", released: true });
  t.match(await usageOf(app, second.id), { usage: "attached", refs: ["page:p1:draft"] });

  await uploads.sync("page:p1:draft", [second.id]);
  t.match(
    await usageOf(app, second.id),
    { usage: "attached" },
    "syncing the same again changes nothing",
  );
});

t.test("using a released image again brings it back", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const { id } = await insertReady(app, storage);
  await uploads.sync("page:p1:draft", [id]);
  await uploads.dropRef("page:p1:draft");

  // Restoring an older version as the draft.
  await uploads.sync("page:p1:draft", [id]);
  t.same(await usageOf(app, id), { usage: "attached", refs: ["page:p1:draft"], released: false });
  t.equal((await storedUpload(app, id))?.releasedAt, null);
});

t.test("only ready uploads can be used, and a refused sync changes nothing", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const ready = await insertReady(app, storage);
  const pending = await insertReady(app, storage, { state: "pending", variants: [], color: null });
  const failed = await insertReady(app, storage, { state: "failed", failure: "not_an_image" });
  const disposing = await insertReady(app, storage, { disposing: true });
  await uploads.sync("page:p1:draft", [ready.id]);

  for (const [ids, code] of [
    [[ready.id, pending.id], "upload_not_ready"],
    [[failed.id], "upload_not_ready"],
    [[disposing.id], "upload_not_found"],
    [["0123456789abcdef01234567"], "upload_not_found"],
    [["nope"], "upload_not_found"],
  ] as const) {
    await t.rejects(uploads.sync("page:p1:draft", ids), { code }, ids.join(", "));
  }
  t.same(await usageOf(app, ready.id), {
    usage: "attached",
    refs: ["page:p1:draft"],
    released: false,
  });
  t.equal((await storedUpload(app, pending.id))?.usage, "unattached");
  await t.rejects(uploads.sync("Page draft", [ready.id]), { message: /Invalid upload reference/ });
});

t.test("syncs inside the caller's transaction", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const { id } = await insertReady(app, storage);
  const session = app.mongo.client.startSession();
  t.teardown(() => session.endSession());

  await t.rejects(
    session.withTransaction(async () => {
      await uploads.sync("page:p1:draft", [id], { session });
      throw new Error("the page could not be saved");
    }),
    { message: "the page could not be saved" },
  );
  t.equal((await storedUpload(app, id))?.usage, "unattached", "rolled back with the page");

  await session.withTransaction(() => uploads.sync("page:p1:draft", [id], { session }));
  t.equal((await storedUpload(app, id))?.usage, "attached");
});

t.test("a use can ask for uploads made for it", async (t) => {
  const { app, storage, uploads } = await setUp(t);
  const logo = await insertReady(app, storage, { purpose: "logo" });
  const image = await insertReady(app, storage);
  await uploads.sync("resume-entry:r1", [logo.id], { purpose: "logo" });
  t.match(await usageOf(app, logo.id), { usage: "attached" });
  await t.rejects(uploads.sync("resume-entry:r1", [image.id], { purpose: "logo" }), {
    code: "upload_not_found",
  });
  t.match(await usageOf(app, logo.id), { usage: "attached" }, "a refused call changes nothing");
});
