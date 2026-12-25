import { ObjectId } from "mongodb";
import sharp from "sharp";
import t from "tap";
import { IMAGES_QUEUE } from "../../../src/modules/uploads/plugin.ts";
import { sessionCookie, signIn } from "../../helpers/auth.ts";
import { eventually } from "../../helpers/eventually.ts";
import { startStack } from "../../helpers/stack.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import {
  postComplete,
  putImage,
  solid,
  STORAGE_ENVIRONMENT,
  TEST_PUBLIC_URL,
  waitForUpload,
} from "../../helpers/uploads.ts";

type Teardown = Parameters<typeof startStack>[0];

async function setUp(test: Teardown, options: Partial<Parameters<typeof startStack>[1]> = {}) {
  const storage = fakeObjectStore();
  const stack = await startStack(test, {
    environment: STORAGE_ENVIRONMENT,
    objectStore: storage.store,
    ...options,
  });
  const cookie = sessionCookie(await signIn(stack.api));
  return { ...stack, storage, cookie };
}

/** Puts an upload straight into `processing` and queues it without the pause between attempts. */
async function queueImpatiently(stack: Awaited<ReturnType<typeof setUp>>, id: string) {
  await stack.api.mongo.database
    .collection("uploads")
    .updateOne({ _id: new ObjectId(id) }, { $set: { state: "processing" } });
  await stack.producers.images.add({ id });
}

t.test(
  "a photo becomes public WebP variants with its color; the original stays private",
  async (t) => {
    const stack = await setUp(t);
    const { api, cookie, storage } = stack;
    const photo = await solid(1600, 900, "#2266aa").jpeg().toBuffer();
    const upload = await putImage(api, cookie, storage, photo);
    await postComplete(api, cookie, upload.id);

    const ready = await waitForUpload(api, cookie, upload.id);
    t.match(ready, { id: upload.id, state: "ready", failure: null });
    const { image } = ready;
    t.match(image, { id: upload.id, width: 1600, height: 900, color: /^#[0-9a-f]{6}$/ });
    t.same(
      image!.variants.map(({ width, height }) => [width, height]),
      [
        [480, 270],
        [960, 540],
        [1440, 810],
        [1600, 900],
      ],
    );
    t.equal(image!.url, image!.variants.at(-1)!.url, "url is the largest variant");

    for (const { url, width } of image!.variants) {
      t.match(
        url,
        new RegExp(`^${TEST_PUBLIC_URL}/test/uploads/${upload.id}/${width}-[0-9a-f]{32}\\.webp$`),
      );
      const key = url.slice(TEST_PUBLIC_URL.length + 1);
      const body = storage.readPublic(key);
      t.ok(body, `${width} is public`);
      t.match(await sharp(body!).metadata(), { format: "webp", width });
      t.equal(storage.objects.get(key)!.cacheControl, "public, max-age=31536000, immutable");
    }
    t.match(
      image!.og,
      new RegExp(`^${TEST_PUBLIC_URL}/test/uploads/${upload.id}/og-[0-9a-f]{32}\\.jpg$`),
    );
    const og = storage.readPublic(image!.og!.slice(TEST_PUBLIC_URL.length + 1));
    t.match(await sharp(og!).metadata(), { format: "jpeg", width: 1200, height: 630 });
    const original = [...storage.objects.keys()].find((key) => key.includes("/original-"))!;
    t.equal(storage.readPublic(original), null, "the original is not public");
    t.notMatch(JSON.stringify(ready), "original", "nor is its key ever shown");
    await eventually(() => stack.logged("upload_processed").length === 1);
    t.match(stack.logged("upload_processed"), [{ upload: upload.id }]);
  },
);

t.test("a text file named .jpg fails at once, and its original is deleted", async (t) => {
  const stack = await setUp(t);
  const { api, cookie, storage } = stack;
  const upload = await putImage(api, cookie, storage, Buffer.from("not a photo at all"));
  await postComplete(api, cookie, upload.id);

  const failed = await waitForUpload(api, cookie, upload.id);
  t.match(failed, { state: "failed", failure: "not_an_image", image: null });
  // Deleted right after the upload is marked failed.
  await eventually(() => storage.objects.size === 0);
  t.match(stack.logged("upload_unusable"), [{ upload: upload.id, failure: "not_an_image" }]);
  t.same(stack.logged("job_retrying"), [], "not tried again");
});

t.test("an image that is too large fails at once", async (t) => {
  const stack = await setUp(t, { imageLimits: { maxPixels: 100, maxSide: 100 } });
  const { api, cookie, storage } = stack;
  const upload = await putImage(
    api,
    cookie,
    storage,
    await solid(20, 20).png().toBuffer(),
    "image/png",
  );
  await postComplete(api, cookie, upload.id);
  t.match(await waitForUpload(api, cookie, upload.id), {
    state: "failed",
    failure: "image_too_large",
  });
});

t.test("storage that is briefly gone is waited out", async (t) => {
  const stack = await setUp(t);
  const { api, cookie, storage } = stack;
  const upload = await putImage(api, cookie, storage, await solid(100, 50).jpeg().toBuffer());
  storage.fail(2);
  await queueImpatiently(stack, upload.id);

  t.match(await waitForUpload(api, cookie, upload.id), { state: "ready", image: { width: 100 } });
  t.equal(stack.logged("job_retrying").length, 2);
});

t.test("storage that stays gone fails the upload after the last attempt", async (t) => {
  const stack = await setUp(t);
  const { api, cookie, storage } = stack;
  const upload = await putImage(api, cookie, storage, await solid(100, 50).jpeg().toBuffer());
  storage.fail(Number.POSITIVE_INFINITY);
  await queueImpatiently(stack, upload.id);

  t.match(await waitForUpload(api, cookie, upload.id), {
    state: "failed",
    failure: "processing_failed",
  });
  // Marked failed in the last attempt, logged once BullMQ has given up.
  await eventually(() => stack.logged("job_failed").length === 1);
  t.match(stack.logged("job_failed"), [{ queue: "images", attemptsMade: IMAGES_QUEUE.attempts }]);
});

t.test("a job for an upload that is done, gone or failed changes nothing", async (t) => {
  const stack = await setUp(t);
  const { api, cookie, storage } = stack;
  const upload = await putImage(api, cookie, storage, await solid(100, 50).jpeg().toBuffer());
  await postComplete(api, cookie, upload.id);
  const ready = await waitForUpload(api, cookie, upload.id);

  const producer = stack.producers.images;
  const written = storage.objects.size;
  await producer.add({ id: upload.id }, { id: `${upload.id}-again` });
  await producer.add({ id: new ObjectId().toHexString() });
  await eventually(() => stack.logged("upload_processed").length === 3);
  t.equal(storage.objects.size, written);
  t.same((await waitForUpload(api, cookie, upload.id)).image, ready.image);
});

t.test("images() resolves ready uploads by id and leaves out the rest", async (t) => {
  const stack = await setUp(t);
  const { api, cookie, storage } = stack;
  const ready = await putImage(api, cookie, storage, await solid(100, 50).jpeg().toBuffer());
  await postComplete(api, cookie, ready.id);
  await waitForUpload(api, cookie, ready.id);
  const pending = await putImage(api, cookie, storage, await solid(10, 10).jpeg().toBuffer());

  const images = await api.uploads.images([
    ready.id,
    pending.id,
    new ObjectId().toHexString(),
    "nope",
  ]);
  t.same([...images.keys()], [ready.id]);
  t.match(images.get(ready.id), { width: 100, height: 50 });
  t.same(await api.uploads.images([]), new Map());
});
