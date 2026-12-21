import { Redis } from "ioredis";
import t from "tap";
import { buildTestApp } from "./helpers/app.ts";
import { TEST_REDIS_URL } from "./helpers/environment.ts";

t.test("buildTestApp isolates and cleans up database and Redis keys", async (t) => {
  let database = "";
  let prefix = "";

  await t.test("first app", async (t) => {
    const app = await buildTestApp(t);
    database = app.mongo.database.databaseName;
    prefix = app.redis.options.keyPrefix ?? "";

    await app.mongo.database.collection("probe").insertOne({ a: 1 });
    await app.redis.set("probe", "1");
    t.match(database, /^test-/);
    t.match(prefix, /^test:/);
  });

  const second = await buildTestApp(t);
  t.not(second.mongo.database.databaseName, database, "each app gets its own database");

  const databases = await second.mongo.client.db("admin").admin().listDatabases();
  t.notOk(
    databases.databases.some((entry) => entry.name === database),
    "database dropped",
  );

  const raw = new Redis(TEST_REDIS_URL);
  t.teardown(() => raw.quit());
  t.same(await raw.keys(`${prefix}*`), [], "keys deleted");
});
