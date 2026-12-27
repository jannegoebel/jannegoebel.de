import t from "tap";
import { createUploadsRepository } from "../../../src/modules/uploads/repository.ts";
import { createUploadsService } from "../../../src/modules/uploads/service.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { signedIn } from "../../helpers/auth.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import {
  getUpload,
  insertReady,
  postComplete,
  postUpload,
  putImage,
  solid,
  STORAGE_ENVIRONMENT,
} from "../../helpers/uploads.ts";

const JPEG = { purpose: "image", contentType: "image/jpeg", size: 1000 };

async function setUp(test: Parameters<typeof buildTestApp>[0]) {
  const storage = fakeObjectStore();
  const app = await buildTestApp(test, {
    objectStore: storage.store,
    environment: STORAGE_ENVIRONMENT,
  });
  const { cookie } = await signedIn(app);
  return { app, storage, cookie };
}

t.test("announcing returns a URL for exactly that file, below the prefix", async (t) => {
  const { app, cookie, storage } = await setUp(t);
  const response = await postUpload(app, cookie, JPEG);

  t.equal(response.statusCode, 200);
  const { message, data } = response.json();
  t.equal(message, "upload_created");
  t.match(data, {
    upload: {
      id: /^[0-9a-f]{24}$/,
      purpose: "image",
      state: "pending",
      failure: null,
      image: null,
    },
    contentType: "image/jpeg",
  });
  const key = new URL(data.url).pathname.slice(1);
  t.match(key, new RegExp(`^test/uploads/${data.upload.id}/original-[0-9a-f]{32}$`));
  t.equal(storage.objects.size, 0, "nothing is stored before the browser uploads");
});

t.test("refuses types and sizes the purpose does not allow", async (t) => {
  const { app, cookie } = await setUp(t);
  const answer = async (payload: object) => {
    const response = await postUpload(app, cookie, { ...JPEG, ...payload });
    return [response.statusCode, response.json().message];
  };

  t.same(await answer({ contentType: "image/svg+xml" }), [415, "upload_type_not_allowed"]);
  t.same(await answer({ contentType: "image/heic" }), [415, "upload_type_not_allowed"]);
  t.same(await answer({ contentType: "image/gif" }), [415, "upload_type_not_allowed"]);
  t.same(await answer({ size: 30 * 1024 * 1024 + 1 }), [413, "upload_too_large"]);
  t.same(await answer({ size: 30 * 1024 * 1024 }), [200, "upload_created"], "exactly 30 MB");
  t.same(await answer({ size: 0 }), [400, "validation_failed"]);
  t.same(await answer({ purpose: "avatar" }), [400, "validation_failed"]);
  for (const contentType of ["image/png", "image/webp", "image/avif"]) {
    t.same(await answer({ contentType }), [200, "upload_created"], contentType);
  }
});

t.test("completing checks the file in storage and queues it once", async (t) => {
  const { app, cookie, storage } = await setUp(t);
  const file = await solid(40, 20).jpeg().toBuffer();
  const upload = await putImage(app, cookie, storage, file);

  const first = await postComplete(app, cookie, upload.id);
  t.equal(first.statusCode, 200);
  t.match(first.json().data, { id: upload.id, state: "processing", image: null });

  const again = await postComplete(app, cookie, upload.id);
  t.equal(again.statusCode, 200, "completing twice changes nothing");
  t.equal(again.json().data.state, "processing");
  t.match((await getUpload(app, cookie, upload.id)).json().data, { state: "processing" });
});

t.test("completing before the file arrived, or with another file, fails", async (t) => {
  const { app, cookie, storage } = await setUp(t);

  const announced = (await postUpload(app, cookie, JPEG)).json().data;
  const missing = await postComplete(app, cookie, announced.upload.id);
  t.same([missing.statusCode, missing.json().message], [409, "upload_missing"]);

  // Someone with the keys could still write another object there.
  const key = new URL(announced.url).pathname.slice(1);
  storage.objects.set(key, {
    body: new Uint8Array(999),
    contentType: "image/jpeg",
    cacheControl: null,
  });
  const shorter = await postComplete(app, cookie, announced.upload.id);
  t.same([shorter.statusCode, shorter.json().message], [409, "upload_mismatch"]);

  storage.objects.set(key, {
    body: new Uint8Array(1000),
    contentType: "image/png",
    cacheControl: null,
  });
  const otherType = await postComplete(app, cookie, announced.upload.id);
  t.same([otherType.statusCode, otherType.json().message], [409, "upload_mismatch"]);
  t.equal((await getUpload(app, cookie, announced.upload.id)).json().data.state, "pending");
});

t.test("unknown and malformed ids are not found", async (t) => {
  const { app, cookie } = await setUp(t);
  for (const id of [
    "0123456789abcdef01234567",
    "nope",
    "0123456789ABCDEF01234567",
    "000000000000",
  ]) {
    const read = await getUpload(app, cookie, id);
    t.same([read.statusCode, read.json().message], [404, "upload_not_found"], `GET ${id}`);
    const complete = await postComplete(app, cookie, id);
    t.same(
      [complete.statusCode, complete.json().message],
      [404, "upload_not_found"],
      `complete ${id}`,
    );
  }
});

t.test("several uploads are read at once, in the order asked for", async (t) => {
  const { app, cookie, storage } = await setUp(t);
  const list = async (ids: string[]) =>
    app.inject({
      url: "/internal/v1/uploads",
      query: { ids: ids.join(",") },
      headers: { cookie: cookie! },
    });
  const ready = await insertReady(app, storage);
  const { upload: pending } = (await postUpload(app, cookie, JPEG)).json().data;
  const unknown = "0123456789abcdef01234567";

  const response = await list([pending.id, unknown, ready.id, "nope", pending.id]);
  t.equal(response.statusCode, 200);
  t.match(response.json().data, [
    { id: pending.id, state: "pending", image: null },
    { id: ready.id, state: "ready", image: { id: ready.id } },
  ]);
  t.equal(response.json().data.length, 2, "each once, unknown ones left out");
  t.same((await list([])).json().data, []);

  t.same((await list(Array(200).fill(unknown))).json().data, []);
  t.equal((await list(Array(201).fill(unknown))).json().message, "validation_failed");
  t.equal(
    (await app.inject({ url: "/internal/v1/uploads", headers: { cookie: cookie! } })).statusCode,
    400,
  );
  t.equal((await app.inject({ url: `/internal/v1/uploads?ids=${unknown}` })).statusCode, 401);
});

t.test("without storage, announcing answers storage_unavailable", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const response = await postUpload(app, cookie, JPEG);
  t.same([response.statusCode, response.json().message], [503, "storage_unavailable"]);
});

t.test("storage that fails while completing answers storage_unavailable", async (t) => {
  const { app, cookie, storage } = await setUp(t);
  const upload = await putImage(app, cookie, storage, await solid(10, 10).jpeg().toBuffer());
  storage.fail();
  const response = await postComplete(app, cookie, upload.id);
  t.same([response.statusCode, response.json().message], [503, "storage_unavailable"]);
  t.equal(
    (await getUpload(app, cookie, upload.id)).json().data.state,
    "pending",
    "can be completed later",
  );
});

t.test("a failure to queue leaves the upload to be completed again", async (t) => {
  const { app, cookie, storage } = await setUp(t);
  const upload = await putImage(app, cookie, storage, await solid(10, 10).jpeg().toBuffer());
  const uploads = createUploadsService({
    repository: createUploadsRepository(app.mongo.database),
    storage: app.storage,
    enqueue: async () => {
      throw new Error("Redis is gone");
    },
    log: app.log,
  });

  await t.rejects(uploads.complete(upload.id), { message: "Redis is gone" });
  t.equal((await uploads.get(upload.id)).state, "pending");
  const response = await postComplete(app, cookie, upload.id);
  t.equal(response.json().data.state, "processing", "completing again works");
});

t.test("only the signed-in User, from the dashboard", async (t) => {
  const { app, cookie } = await setUp(t);
  const anonymous = await postUpload(app, undefined, JPEG);
  t.same([anonymous.statusCode, anonymous.json().message], [401, "unauthorized"]);
  const read = await getUpload(app, undefined, "0123456789abcdef01234567");
  t.equal(read.statusCode, 401);

  const foreign = await app.inject({
    method: "POST",
    url: "/internal/v1/uploads",
    headers: { cookie: cookie!, origin: "http://127.0.0.1:4310" },
    payload: JPEG,
  });
  t.same([foreign.statusCode, foreign.json().message], [403, "forbidden"]);
});
