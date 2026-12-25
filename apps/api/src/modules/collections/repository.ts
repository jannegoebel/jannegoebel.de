import type { Language } from "@jg/content";
import type { ClientSession, Db, ObjectId } from "mongodb";
import { type CollectionDocument, KEY_INDEX, SLUG_INDEX } from "./schemas.ts";

export function createCollectionsRepository(database: Db) {
  const collection = database.collection<CollectionDocument>("collections");
  return {
    prepare: async () => {
      await collection.createIndexes([
        { key: { key: 1 }, name: KEY_INDEX, unique: true },
        { key: { "slug.de": 1 }, name: SLUG_INDEX.de, unique: true },
        { key: { "slug.en": 1 }, name: SLUG_INDEX.en, unique: true },
      ]);
    },
    list: () => collection.find().sort({ createdAt: 1 }).toArray(),
    findById: (id: ObjectId, session?: ClientSession) =>
      collection.findOne({ _id: id }, { session }),
    findBySlug: (language: Language, slug: string) =>
      collection.findOne({ [`slug.${language}`]: slug }),
    insert: async (document: CollectionDocument, session: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    update: (id: ObjectId, changes: Partial<CollectionDocument>, session: ClientSession) =>
      collection.findOneAndUpdate(
        { _id: id },
        { $set: { ...changes, updatedAt: new Date() } },
        { returnDocument: "after", session },
      ),
    delete: (id: ObjectId, session: ClientSession) =>
      collection.deleteOne({ _id: id }, { session }),
  };
}

export type CollectionsRepository = ReturnType<typeof createCollectionsRepository>;
