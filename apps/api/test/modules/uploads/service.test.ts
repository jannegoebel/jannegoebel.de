import { ObjectId } from "mongodb";
import t from "tap";
import type { Application } from "../../../src/app.ts";
import {
  createUploadsRepository,
  type UploadsRepository,
} from "../../../src/modules/uploads/repository.ts";
import { createUploadsService } from "../../../src/modules/uploads/service.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { signedIn } from "../../helpers/auth.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import { putImage, solid, STORAGE_ENVIRONMENT } from "../../helpers/uploads.ts";

// What only happens when two things race: shown with a repository that answers as if the other
// one had just won.

async function setUp(test: Parameters<typeof buildTestApp>[0]) {
  const storage = fakeObjectStore();
  const app = await buildTestApp(test, {
    objectStore: storage.store,
    environment: STORAGE_ENVIRONMENT,
  });
  const { cookie } = await signedIn(app);
  const repository = createUploadsRepository(app.mongo.database);
  const service = (overrides: Partial<UploadsRepository> = {}) =>
    createUploadsService({
      repository: { ...repository, ...overrides },
      storage: app.storage,
      enqueue: async () => {},
      log: app.log,
    });
  return { app, storage, cookie, repository, service };
}

const processing = (app: Application, id: string) =>
  app.mongo.database
    .collection("uploads")
    .updateOne({ _id: new ObjectId(id) }, { $set: { state: "processing" } });

t.test("completing while another request completes answers with that one's result", async (t) => {
  const { app, cookie, storage, repository, service } = await setUp(t);
  const upload = await putImage(app, cookie, storage, await solid(10, 10).jpeg().toBuffer());
  const raced = service({
    transition: async (id, from, changes) => {
      // The other request moves it on first.
      await repository.transition(id, from, changes);
      return null;
    },
  });
  t.equal((await raced.complete(upload.id)).state, "processing");
});

t.test("an original that vanished before processing fails the upload", async (t) => {
  const { app, cookie, storage, service } = await setUp(t);
  const upload = await putImage(app, cookie, storage, await solid(10, 10).jpeg().toBuffer());
  await processing(app, upload.id);
  storage.objects.clear();

  await service().process(upload.id);
  t.match(await service().get(upload.id), { state: "failed", failure: "not_an_image" });
});

t.test("an upload that changed while it was rendered gets no files", async (t) => {
  const { app, cookie, storage, repository, service } = await setUp(t);
  const upload = await putImage(app, cookie, storage, await solid(10, 10).jpeg().toBuffer());
  await processing(app, upload.id);
  const raced = service({
    // In between, the last attempt gave it up.
    transition: async (id) => {
      await repository.transition(id, ["processing"], {
        state: "failed",
        failure: "processing_failed",
      });
      return null;
    },
  });

  await raced.process(upload.id);
  t.equal(storage.objects.size, 1, "only the original");
  t.match(await service().get(upload.id), { state: "failed", failure: "processing_failed" });
});

t.test("an upload the cleanup job claims between check and write cannot be used", async (t) => {
  const { app, cookie, storage, repository, service } = await setUp(t);
  const upload = await putImage(app, cookie, storage, await solid(10, 10).jpeg().toBuffer());
  await app.mongo.database
    .collection("uploads")
    .updateOne({ _id: new ObjectId(upload.id) }, { $set: { state: "ready" } });
  const raced = service({
    addRef: async (ids, ref, session) => {
      // The cleanup job claims it just before.
      await app.mongo.database.collection("uploads").updateOne({}, { $set: { disposing: true } });
      return repository.addRef(ids, ref, session);
    },
  });
  await t.rejects(raced.sync("page:p1:draft", [upload.id]), { code: "upload_not_found" });
});
