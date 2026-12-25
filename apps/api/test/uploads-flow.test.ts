import t from "tap";
import { consumerHeaders } from "./helpers/api-key.ts";
import { DASHBOARD_ORIGIN, sessionCookie, signIn } from "./helpers/auth.ts";
import { startStack } from "./helpers/stack.ts";
import { fakeObjectStore } from "./helpers/storage.ts";
import {
  postComplete,
  putImage,
  solid,
  STORAGE_ENVIRONMENT,
  storedUpload,
  waitForUpload,
} from "./helpers/uploads.ts";

const DAY = 24 * 60 * 60 * 1000;

// The way of an image as the dashboard and website take it, with API and worker as in production:
// announce, upload, complete, wait, use, replace, and the replaced one is gone a week later.
t.test("an image from the dashboard to the website and out again", async (t) => {
  const storage = fakeObjectStore();
  const { api, lines } = await startStack(t, {
    environment: STORAGE_ENVIRONMENT,
    objectStore: storage.store,
  });
  const cookie = sessionCookie(await signIn(api));
  const show = async (uploadId: string | null) =>
    (
      await api.inject({
        method: "PUT",
        url: "/internal/v1/dev/image",
        headers: { cookie, origin: DASHBOARD_ORIGIN },
        payload: { uploadId },
      })
    ).json();
  const consumer = await consumerHeaders(api);
  const website = async () =>
    (await api.inject({ url: "/public/v1/dev/image", headers: consumer })).json().data.image;

  const upload = async (color: string) => {
    const { id } = await putImage(
      api,
      cookie,
      storage,
      await solid(2000, 1000, color).jpeg().toBuffer(),
    );
    t.equal((await postComplete(api, cookie, id)).json().data.state, "processing");
    t.match(await waitForUpload(api, cookie, id), { state: "ready" });
    return id;
  };

  // Not usable before it is ready.
  const early = await putImage(api, cookie, storage, await solid(10, 10).jpeg().toBuffer());
  t.equal((await show(early.id)).message, "upload_not_ready");

  const first = await upload("#2266aa");
  t.match((await show(first)).data.image, { id: first, width: 2000, height: 1000 });
  const shown = await website();
  t.same(
    shown.variants.map(({ width }: { width: number }) => width),
    [480, 960, 1440, 1920, 2000],
  );
  t.ok(
    storage.readPublic(shown.url.slice(shown.url.indexOf("/test/") + 1)),
    "the website can load it",
  );

  const second = await upload("#aa6622");
  await show(second);
  t.not((await website()).url, shown.url, "the website shows the new one");
  t.equal((await storedUpload(api, first))?.usage, "released");

  // Six days later the old one may still come back; after a week it is gone.
  t.same(
    await api.uploads.cleanUp(new Date(Date.now() + 6 * DAY)),
    { deleted: 1 },
    "the early one, unused",
  );
  t.ok(await storedUpload(api, first));
  t.same(await api.uploads.cleanUp(new Date(Date.now() + 8 * DAY)), { deleted: 1 });
  t.equal(await storedUpload(api, first), null);
  t.notOk(
    [...storage.objects.keys()].some((key) => key.includes(first)),
    "none of its files are left",
  );
  t.match((await website()).url, second, "the image in use stays");

  // What is logged names uploads, never their keys.
  const logged = JSON.stringify(lines);
  for (const key of storage.objects.keys()) t.notMatch(logged, key.split("/").at(-1)!);
});
