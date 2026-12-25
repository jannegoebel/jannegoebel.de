import t from "tap";
import { generateApiKey } from "../../../src/modules/api-keys/key.ts";
import { API_KEY_LIMIT, E2E_KEY_NAME } from "../../../src/modules/api-keys/plugin.ts";
import type { ApiKeysRepository } from "../../../src/modules/api-keys/repository.ts";
import {
  createApiKeysService,
  LAST_USED_INTERVAL_MS,
} from "../../../src/modules/api-keys/service.ts";
import { consumerHeaders } from "../../helpers/api-key.ts";
import { buildTestApp } from "../../helpers/app.ts";
import { DASHBOARD_ORIGIN, signedIn } from "../../helpers/auth.ts";
import { captureLogs } from "../../helpers/log-capture.ts";

const STATUS = "/public/v1/status";

t.test("a key is shown once, then only its prefix and dates", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const headers = { cookie, origin: DASHBOARD_ORIGIN };

  const created = await app.inject({
    method: "POST",
    url: "/internal/v1/api-keys",
    headers,
    payload: { name: " website " },
  });
  t.equal(created.statusCode, 200);
  t.equal(created.headers["cache-control"], "no-store");
  const { apiKey, key } = created.json().data;
  t.match(key, /^jg_[A-Za-z0-9_-]{43}$/);
  t.same(
    { name: apiKey.name, prefix: apiKey.prefix, lastUsedAt: apiKey.lastUsedAt },
    { name: "website", prefix: key.slice(0, 11), lastUsedAt: null },
  );

  const list = await app.inject({ url: "/internal/v1/api-keys", headers });
  t.same(list.json().data, [apiKey]);
  t.notMatch(list.body, key.slice(11), "the key itself is nowhere");

  const { events } = await app.audit.list({ limit: 50 });
  t.ok(
    events.some((event) => event.type === "api_key.created"),
    "in the audit log",
  );
});

t.test("names are unique, ignoring case", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const create = (name: string) =>
    app.inject({
      method: "POST",
      url: "/internal/v1/api-keys",
      headers: { cookie, origin: DASHBOARD_ORIGIN },
      payload: { name },
    });
  t.equal((await create("Website")).statusCode, 200);
  const taken = await create("website");
  t.equal(taken.statusCode, 409);
  t.same(taken.json().issues, [{ path: "name", code: "api_key_name_taken" }]);
});

t.test("public routes need a valid key", async (t) => {
  const app = await buildTestApp(t);
  const headers = await consumerHeaders(app);

  t.equal((await app.inject({ url: STATUS, headers })).statusCode, 200);
  for (const key of [undefined, "", "jg_short", generateApiKey().key, `${headers["x-api-key"]}x`]) {
    const response = await app.inject({
      url: STATUS,
      headers: key === undefined ? {} : { "x-api-key": key },
    });
    t.same([response.statusCode, response.json().message], [401, "api_key_invalid"], String(key));
  }
});

t.test("a revoked key stops working at once", async (t) => {
  const app = await buildTestApp(t);
  const { cookie } = await signedIn(app);
  const headers = await consumerHeaders(app);
  const { id } = (await app.apiKeys.list())[0]!;

  const revoke = (keyId: string) =>
    app.inject({
      method: "DELETE",
      url: `/internal/v1/api-keys/${keyId}`,
      headers: { cookie, origin: DASHBOARD_ORIGIN },
    });
  t.equal((await revoke(id!)).statusCode, 200);
  t.equal((await app.inject({ url: STATUS, headers })).statusCode, 401);
  t.same((await revoke(id!)).json().message, "api_key_not_found");
  t.same((await revoke("not-an-id")).json().message, "api_key_not_found");
  t.ok(
    (await app.audit.list({ limit: 50 })).events.some((event) => event.type === "api_key.revoked"),
  );
});

t.test("the last use is written at most every five minutes", async (t) => {
  const app = await buildTestApp(t);
  const headers = await consumerHeaders(app);
  const lastUsed = async () => (await app.apiKeys.list())[0]!.lastUsedAt;

  await app.inject({ url: STATUS, headers });
  const first = await lastUsed();
  t.ok(first);
  await app.inject({ url: STATUS, headers });
  t.equal(await lastUsed(), first, "not again within the interval");

  const earlier = new Date(Date.parse(first!) - LAST_USED_INTERVAL_MS);
  await app.mongo.database.collection("api-keys").updateOne({}, { $set: { lastUsedAt: earlier } });
  await app.inject({ url: STATUS, headers });
  t.ok(Date.parse((await lastUsed())!) > earlier.getTime(), "again after it");
});

t.test("each key has its own limit", async (t) => {
  const app = await buildTestApp(t);
  const website = await consumerHeaders(app, "website");
  const other = await consumerHeaders(app, "other");
  for (let count = 0; count < API_KEY_LIMIT.max; count++) {
    await app.inject({ url: STATUS, headers: website });
  }
  const limited = await app.inject({ url: STATUS, headers: website });
  t.same([limited.statusCode, limited.json().message], [429, "rate_limited"]);
  t.ok(Number(limited.headers["retry-after"]) > 0);
  t.equal((await app.inject({ url: STATUS, headers: other })).statusCode, 200);
});

t.test("keys never reach the log", async (t) => {
  const logs = captureLogs();
  const app = await buildTestApp(t, { logger: logs.logger });
  const { cookie } = await signedIn(app);
  const created = await app.inject({
    method: "POST",
    url: "/internal/v1/api-keys",
    headers: { cookie, origin: DASHBOARD_ORIGIN },
    payload: { name: "website" },
  });
  const { key } = created.json().data;
  await app.inject({ url: STATUS, headers: { "x-api-key": key } });
  await app.inject({ url: STATUS, headers: { "x-api-key": `${key}x` } });
  t.notMatch(JSON.stringify(logs.lines), key.slice(3), "neither the key nor a mistyped one");
  t.match(JSON.stringify(logs.lines), /api_key_created/);
});

t.test("the e2e key is set up at every start, under its name", async (t) => {
  const { key } = generateApiKey();
  const app = await buildTestApp(t, { environment: { E2E_API_KEY: key, DEV_ROUTES: true } });
  await app.ready();
  t.equal((await app.inject({ url: STATUS, headers: { "x-api-key": key } })).statusCode, 200);

  const next = generateApiKey().key;
  await app.apiKeys.ensure(E2E_KEY_NAME, next);
  const keys = await app.apiKeys.list();
  t.same(
    keys.map((each) => each.name),
    [E2E_KEY_NAME],
    "one key, replaced in place",
  );
  t.equal((await app.inject({ url: STATUS, headers: { "x-api-key": key } })).statusCode, 401);
  t.equal((await app.inject({ url: STATUS, headers: { "x-api-key": next } })).statusCode, 200);
});

t.test("other failures of the database are passed on, not taken for a name in use", async (t) => {
  const failure = new Error("database is down");
  const service = createApiKeysService({
    insert: async () => {
      throw failure;
    },
  } as unknown as ApiKeysRepository);
  await t.rejects(service.create({ name: "website" }), failure);
});
