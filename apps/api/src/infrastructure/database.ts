import fastifyPlugin from "fastify-plugin";
import { type Db, MongoClient, type MongoClientOptions } from "mongodb";

declare module "fastify" {
  interface FastifyInstance {
    mongo: { client: MongoClient; database: Db };
  }
}

export type DatabaseOptions = {
  url: string;
  database: string;
  /** A client the caller owns and closes, e.g. in tests. */
  client?: MongoClient;
  clientOptions?: MongoClientOptions;
  connect: boolean;
};

export const REPLICA_SET_REQUIRED =
  "MongoDB must run as a replica set, because transactions need one";

/** Connects to MongoDB and fails the start if it is unreachable or not a replica set. */
export const databasePlugin = fastifyPlugin(
  async (app, { url, database, client, clientOptions, connect }: DatabaseOptions) => {
    const mongoClient =
      client ??
      new MongoClient(url, {
        appName: "jannegoebel-api",
        ignoreUndefined: true,
        serverSelectionTimeoutMS: 5_000,
        ...clientOptions,
      });

    if (connect) {
      try {
        await mongoClient.connect();
        const hello = await mongoClient.db("admin").command({ hello: 1 });
        if (!hello.setName) throw new Error(REPLICA_SET_REQUIRED);
      } catch (error) {
        if (!client) await mongoClient.close();
        throw error;
      }
    }

    if (!client) app.addHook("onClose", () => mongoClient.close());
    app.decorate("mongo", { client: mongoClient, database: mongoClient.db(database) });
  },
  { name: "database" },
);
