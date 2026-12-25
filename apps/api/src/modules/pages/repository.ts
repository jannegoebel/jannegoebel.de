import { type PropertyDefinition, pruneValues } from "@jg/content";
import type { ClientSession, Db, ObjectId } from "mongodb";
import { isDeepStrictEqual } from "node:util";
import type { PageDocument, TemplateDocument, VersionDocument } from "./schemas.ts";

export function createPagesRepository(database: Db) {
  const collection = database.collection<PageDocument>("pages");
  return {
    prepare: async () => {
      await collection.createIndexes([{ key: { collectionId: 1, kind: 1, order: 1 } }]);
    },
    insert: async (document: PageDocument, session?: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    findById: (id: ObjectId, session?: ClientSession) =>
      collection.findOne({ _id: id }, { session }),
    findSingleton: (collectionId: ObjectId, session?: ClientSession) =>
      collection.findOne({ collectionId, kind: "singleton" }, { session }),
    listSubpages: (collectionId: ObjectId, session?: ClientSession) =>
      collection.find({ collectionId, kind: "subpage" }, { session }).sort({ order: 1 }).toArray(),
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
    /** Writes a new draft only if nobody saved one since `revision`; false if somebody did. */
    saveDraft: async (
      id: ObjectId,
      revision: number,
      draft: PageDocument["draft"],
      session: ClientSession,
    ) => {
      const { matchedCount } = await collection.updateOne(
        { _id: id, revision },
        { $set: { draft, updatedAt: new Date() }, $inc: { revision: 1 } },
        { session },
      );
      return matchedCount === 1;
    },
    update: (id: ObjectId, changes: Partial<PageDocument>, session: ClientSession) =>
      collection.findOneAndUpdate(
        { _id: id },
        { $set: { ...changes, updatedAt: new Date() }, $inc: { revision: 1 } },
        { returnDocument: "after", session },
      ),
    /** Publishes only what nobody changed since `revision`; false if somebody did. */
    publish: async (
      id: ObjectId,
      revision: number,
      changes: Pick<PageDocument, "published" | "firstPublishedAt">,
      session: ClientSession,
    ) => {
      const { matchedCount } = await collection.updateOne(
        { _id: id, revision },
        { $set: { ...changes, updatedAt: new Date() }, $inc: { revision: 1 } },
        { session },
      );
      return matchedCount === 1;
    },
    setOrder: async (id: ObjectId, order: number, session: ClientSession) => {
      await collection.updateOne({ _id: id }, { $set: { order } }, { session });
    },
    /**
     * Fits the drafts' values to changed definitions; published states keep theirs, and the
     * website shows only what the definitions still know. A draft that changes gets a new
     * revision, so an editor that has it open reloads instead of saving the old values again.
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
        if (isDeepStrictEqual(properties, page.draft.properties)) continue;
        await collection.updateOne(
          { _id: page._id },
          {
            $set: { "draft.properties": properties, updatedAt: new Date() },
            $inc: { revision: 1 },
          },
          { session },
        );
      }
    },
    listByCollection: (collectionId: ObjectId, session: ClientSession) =>
      collection.find({ collectionId }, { session }).toArray(),
    delete: (id: ObjectId, session: ClientSession) =>
      collection.deleteOne({ _id: id }, { session }),
  };
}

export function createVersionsRepository(database: Db) {
  const collection = database.collection<VersionDocument>("page-versions");
  return {
    prepare: async () => {
      await collection.createIndexes([{ key: { pageId: 1, number: -1 } }]);
    },
    latest: (pageId: ObjectId, session?: ClientSession) =>
      collection.findOne({ pageId }, { sort: { number: -1 }, session }),
    insert: async (document: VersionDocument, session: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    list: (pageId: ObjectId) => collection.find({ pageId }).sort({ number: -1 }).toArray(),
    find: (id: ObjectId, pageId: ObjectId) => collection.findOne({ _id: id, pageId }),
    /** The versions past the newest `keep`. */
    beyond: (pageId: ObjectId, keep: number, session: ClientSession) =>
      collection.find({ pageId }, { session }).sort({ number: -1 }).skip(keep).toArray(),
    listFor: (pageId: ObjectId, session: ClientSession) =>
      collection.find({ pageId }, { session, projection: { _id: 1 } }).toArray(),
    delete: (id: ObjectId, session: ClientSession) =>
      collection.deleteOne({ _id: id }, { session }),
  };
}

export function createTemplatesRepository(database: Db) {
  const collection = database.collection<TemplateDocument>("templates");
  return {
    prepare: async () => {
      await collection.createIndexes([{ key: { collectionId: 1, name: 1 } }]);
    },
    list: (collectionId: ObjectId, session?: ClientSession) =>
      collection.find({ collectionId }, { session }).sort({ name: 1 }).toArray(),
    find: (id: ObjectId, session?: ClientSession) => collection.findOne({ _id: id }, { session }),
    insert: async (document: TemplateDocument, session: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    update: (id: ObjectId, changes: Partial<TemplateDocument>, session: ClientSession) =>
      collection.findOneAndUpdate(
        { _id: id },
        { $set: { ...changes, updatedAt: new Date() } },
        { returnDocument: "after", session },
      ),
    delete: (id: ObjectId, session: ClientSession) =>
      collection.deleteOne({ _id: id }, { session }),
  };
}

export type PagesRepository = ReturnType<typeof createPagesRepository>;
export type VersionsRepository = ReturnType<typeof createVersionsRepository>;
export type TemplatesRepository = ReturnType<typeof createTemplatesRepository>;
