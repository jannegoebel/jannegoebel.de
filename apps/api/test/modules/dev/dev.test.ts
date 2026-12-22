import { pino } from "pino";
import t from "tap";
import { createApplication } from "../../../src/app.ts";
import { devRoutesEnabled } from "../../../src/config/environment.ts";
import { consumerHeaders } from "../../helpers/api-key.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { DASHBOARD_ORIGIN, signedIn } from "../../helpers/auth.ts";
import { testEnvironment } from "../../helpers/environment.ts";
import { fakeObjectStore } from "../../helpers/storage.ts";
import {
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
  const { cookie } = await signedIn(app);
  const put = (uploadId: string | null, headers: Record<string, string> = {}) =>
    app.inject({
      method: "PUT",
      url: "/internal/v1/dev/image",
      headers: { cookie, origin: DASHBOARD_ORIGIN, ...headers },
      payload: { uploadId },
    });
  const getInternal = () => app.inject({ url: "/internal/v1/dev/image", headers: { cookie } });
  const consumer = await consumerHeaders(app);
  const getPublic = () => app.inject({ url: "/public/v1/dev/image", headers: consumer });
  return { app, storage, put, getInternal, getPublic };
}

t.test("sets the image of the dev pages, which both APIs show", async (t) => {
  const { app, storage, put, getInternal, getPublic } = await setUp(t);
  t.same((await getPublic()).json().data, { image: null }, "none at first");

  const { id } = await insertReady(app, storage);
  const set = await put(id);
  t.equal(set.statusCode, 200);
  t.match(set.json().data, { image: { id, width: 960, height: 540, color: "#336699" } });
  t.match((await getInternal()).json().data, { image: { id } });

  const { image } = (await getPublic()).json().data;
  t.notOk("id" in image, "the website needs no upload ids");
  t.match(image, { url: new RegExp(`^${TEST_PUBLIC_URL}/test/uploads/${id}/960-`), width: 960 });
  t.equal((await storedUpload(app, id))?.usage, "attached");
});

t.test("a new image releases the old one, and none clears it", async (t) => {
  const { app, storage, put, getPublic } = await setUp(t);
  const first = await insertReady(app, storage);
  const second = await insertReady(app, storage);
  await put(first.id);
  await put(second.id);
  t.equal((await storedUpload(app, first.id))?.usage, "released");
  t.match((await getPublic()).json().data, { image: { width: 960 } });

  t.same((await put(null)).json().data, { image: null });
  t.equal((await storedUpload(app, second.id))?.usage, "released");
  t.same((await getPublic()).json().data, { image: null });
});

t.test("saving twice at once leaves exactly one image", async (t) => {
  const { app, storage, put, getPublic } = await setUp(t);
  const uploads = await Promise.all(Array.from({ length: 4 }, () => insertReady(app, storage)));
  const answers = await Promise.all(uploads.map(({ id }) => put(id)));
  t.same(
    answers.map((answer) => answer.statusCode),
    [200, 200, 200, 200],
  );
  const attached = await app.mongo.database
    .collection("uploads")
    .countDocuments({ refs: "dev:image" });
  t.equal(attached, 1, "one of them, not none and not two");
  t.ok((await getPublic()).json().data.image);
});

t.test("only ready uploads, only the User, only from the dashboard", async (t) => {
  const { app, storage, put, getInternal } = await setUp(t);
  const pending = await insertReady(app, storage, { state: "pending" });
  const ready = await insertReady(app, storage);

  t.same(
    [(await put(pending.id)).statusCode, (await put(pending.id)).json().message],
    [409, "upload_not_ready"],
  );
  t.same((await put("0123456789abcdef01234567")).json().message, "upload_not_found");
  t.equal((await put(ready.id, { origin: "http://127.0.0.1:4310" })).statusCode, 403);
  const anonymous = await app.inject({
    method: "PUT",
    url: "/internal/v1/dev/image",
    payload: { uploadId: null },
  });
  t.equal(anonymous.statusCode, 401);
  t.equal((await app.inject({ url: "/internal/v1/dev/image" })).statusCode, 401);
  t.same((await getInternal()).json().data, { image: null });
});

t.test("the dev routes exist outside production, and in it only when asked for", async (t) => {
  t.equal(devRoutesEnabled({ NODE_ENV: "development" }), true);
  t.equal(devRoutesEnabled({ NODE_ENV: "test" }), true);
  t.equal(devRoutesEnabled({ NODE_ENV: "production" }), false);
  t.equal(devRoutesEnabled({ NODE_ENV: "production", DEV_ROUTES: true }), true, "the e2e build");
  t.equal(devRoutesEnabled({ NODE_ENV: "development", DEV_ROUTES: false }), false);

  const production = async (DEV_ROUTES?: boolean) => {
    const app = await createApplication({
      environment: testEnvironment({
        NODE_ENV: "production",
        ...(DEV_ROUTES !== undefined && { DEV_ROUTES }),
      }),
      logger: pino({ level: "silent" }),
      connectInfrastructure: false,
    });
    t.teardown(() => app.close());
    return app;
  };
  for (const url of ["/public/v1/dev/image", "/internal/v1/dev/image"]) {
    t.equal((await (await production()).inject({ url })).statusCode, 404, `${url} in production`);
  }
  t.not((await (await production(true)).inject({ url: "/public/v1/dev/image" })).statusCode, 404);
});
