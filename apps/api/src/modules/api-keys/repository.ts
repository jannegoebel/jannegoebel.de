import type { Db, ObjectId } from "mongodb";
import type { ApiKeyDocument } from "./schemas.ts";

/** "Website" and "website" are the same name. */
const IGNORE_CASE = { locale: "de", strength: 2 };

export const NAME_INDEX = "name_unique";

export function createApiKeysRepository(database: Db) {
  const collection = database.collection<ApiKeyDocument>("api-keys");
  return {
    createIndexes: async () => {
      await collection.createIndexes([
        { key: { hash: 1 }, unique: true },
        { key: { name: 1 }, name: NAME_INDEX, unique: true, collation: IGNORE_CASE },
      ]);
    },
    list: () => collection.find().sort({ name: 1 }).collation(IGNORE_CASE).toArray(),
    findByHash: (hash: string) => collection.findOne({ hash }),
    insert: async (document: ApiKeyDocument) => {
      await collection.insertOne(document);
    },
    /** Puts the key under the name in place, keeping the document if there is one. */
    replaceByName: async (document: ApiKeyDocument) => {
      const { _id, createdAt, ...fields } = document;
      await collection.updateOne(
        { name: document.name },
        { $set: fields, $setOnInsert: { _id, createdAt } },
        { upsert: true, collation: IGNORE_CASE },
      );
    },
    setLastUsed: async (id: ObjectId, lastUsedAt: Date) => {
      await collection.updateOne({ _id: id }, { $set: { lastUsedAt } });
    },
    delete: (id: ObjectId) => collection.findOneAndDelete({ _id: id }),
  };
}

export type ApiKeysRepository = ReturnType<typeof createApiKeysRepository>;
