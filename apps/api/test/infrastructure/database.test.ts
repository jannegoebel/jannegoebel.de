import Fastify from "fastify";
import { MongoMemoryReplSet, MongoMemoryServer } from "mongodb-memory-server";
import { MongoClient } from "mongodb";
import t from "tap";
import { databasePlugin, REPLICA_SET_REQUIRED } from "../../src/infrastructure/database.ts";

const replicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
t.teardown(() => replicaSet.stop());

t.test("connects to a replica set and closes the client it owns", async (t) => {
  const app = Fastify();
  await app.register(databasePlugin, {
    url: replicaSet.getUri(),
    database: "jannegoebel-test",
    connect: true,
  });

  t.equal(app.mongo.database.databaseName, "jannegoebel-test");
  t.match(await app.mongo.database.command({ ping: 1 }), { ok: 1 });

  let closed = false;
  app.mongo.client.on("topologyClosed", () => (closed = true));
  await app.close();
  t.ok(closed);
});

t.test("leaves an injected client open", async (t) => {
  const client = new MongoClient(replicaSet.getUri());
  t.teardown(() => client.close());

  const app = Fastify();
  await app.register(databasePlugin, {
    url: "unused",
    database: "jannegoebel-test",
    client,
    connect: true,
  });
  t.equal(app.mongo.client, client);
  await app.close();

  t.match(await client.db("admin").command({ ping: 1 }), { ok: 1 });
});

t.test("fails the start without a replica set", async (t) => {
  const standalone = await MongoMemoryServer.create();
  t.teardown(() => standalone.stop());

  const app = Fastify();
  await t.rejects(
    async () => {
      await app.register(databasePlugin, {
        url: standalone.getUri(),
        database: "test",
        connect: true,
      });
    },
    { message: REPLICA_SET_REQUIRED },
  );

  const client = new MongoClient(standalone.getUri());
  t.teardown(() => client.close());
  await t.rejects(async () => {
    await Fastify().register(databasePlugin, {
      url: "unused",
      database: "test",
      client,
      connect: true,
    });
  });
  t.match(
    await client.db("admin").command({ ping: 1 }),
    { ok: 1 },
    "an injected client stays open",
  );
});

t.test("fails the start when MongoDB is unreachable", async (t) => {
  const app = Fastify();
  await t.rejects(
    async () => {
      await app.register(databasePlugin, {
        url: "mongodb://127.0.0.1:1",
        database: "test",
        clientOptions: { serverSelectionTimeoutMS: 200 },
        connect: true,
      });
    },
    { name: "MongoServerSelectionError" },
  );
});

t.test("does not connect when connect is false", async (t) => {
  const client = new MongoClient("mongodb://127.0.0.1:1");
  let opened = false;
  client.on("topologyOpening", () => (opened = true));

  const app = Fastify();
  await app.register(databasePlugin, { url: "unused", database: "test", client, connect: false });
  await app.close();
  t.notOk(opened);
});
