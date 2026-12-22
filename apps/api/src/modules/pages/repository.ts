import { type PropertyDefinition, pruneValues } from "@jg/content";
import type { ClientSession, Db, ObjectId } from "mongodb";
import type { PageDocument } from "./schemas.ts";

export function createPagesRepository(database: Db) {
  const collection = database.collection<PageDocument>("pages");
  return {
    prepare: async () => {
      await collection.createIndexes([{ key: { collectionId: 1, kind: 1, order: 1 } }]);
    },
    insert: async (document: PageDocument, session?: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    findSingleton: (collectionId: ObjectId, session?: ClientSession) =>
      collection.findOne({ collectionId, kind: "singleton" }, { session }),
    countSubpages: (collectionId: ObjectId, session?: ClientSession) =>
      collection.countDocuments({ collectionId, kind: "subpage" }, { session }),
    /** Subpages per collection, for lists of collections. */
    countSubpagesByCollection: async () => {
      const counts = await collection
        .aggregate<{ _id: ObjectId; count: number }>([
          { $match: { kind: "subpage" } },
          { $group: { _id: "$collectionId", count: { $sum: 1 } } },
        ])
        .toArray();
      return new Map(counts.map(({ _id, count }) => [_id.toHexString(), count]));
    },
    /**
     * Fits the drafts' values to changed definitions; published states keep theirs, and the
     * website shows only what the definitions still know.
     */
    pruneDraftProperties: async (
      collectionId: ObjectId,
      definitions: PropertyDefinition[],
      session: ClientSession,
    ) => {
      const pages = await collection
        .find({ collectionId, kind: "subpage" }, { session, projection: { "draft.properties": 1 } })
        .toArray();
      for (const page of pages) {
        const properties = pruneValues(page.draft.properties, definitions);
        await collection.updateOne(
          { _id: page._id },
          { $set: { "draft.properties": properties, updatedAt: new Date() } },
          { session },
        );
      }
    },
    deleteByCollection: (collectionId: ObjectId, session: ClientSession) =>
      collection.deleteMany({ collectionId }, { session }),
  };
}

export type PagesRepository = ReturnType<typeof createPagesRepository>;
