import { LEGAL_PAGE_KEYS, type LegalContent, type LegalPageKey } from "@jg/content";
import type { ClientSession, Db, ObjectId } from "mongodb";
import type { LegalPageDocument, LegalVersionDocument } from "./schemas.ts";

export function createLegalPagesRepository(database: Db) {
  const collection = database.collection<LegalPageDocument>("legal-pages");
  return {
    /** Both texts are always there, empty at first. */
    prepare: async () => {
      for (const key of LEGAL_PAGE_KEYS) {
        await collection.updateOne(
          { _id: key },
          { $setOnInsert: { draft: { de: "", en: "" }, revision: 0, updatedAt: new Date() } },
          { upsert: true },
        );
      }
    },
    /** `prepare` made sure of it. */
    get: async (key: LegalPageKey) => (await collection.findOne({ _id: key }))!,
    /**
     * Writes only if nobody changed the page since `revision`; false if somebody did. Publishing
     * leaves the draft as it is, but counts as a change, so of two publications one is refused.
     */
    change: async (
      key: LegalPageKey,
      revision: number,
      draft: LegalContent,
      session?: ClientSession,
    ) => {
      const { matchedCount } = await collection.updateOne(
        { _id: key, revision },
        { $set: { draft, updatedAt: new Date() }, $inc: { revision: 1 } },
        { session },
      );
      return matchedCount === 1;
    },
  };
}

/** Versions can be added and read, nothing else: what applied once must stay provable. */
export function createLegalVersionsRepository(database: Db) {
  const collection = database.collection<LegalVersionDocument>("legal-page-versions");
  return {
    prepare: async () => {
      await collection.createIndexes([{ key: { page: 1, number: -1 }, unique: true }]);
    },
    insert: async (document: LegalVersionDocument, session: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    latest: (page: LegalPageKey) => collection.findOne({ page }, { sort: { number: -1 } }),
    list: (page: LegalPageKey) => collection.find({ page }).sort({ number: -1 }).toArray(),
    find: (id: ObjectId, page: LegalPageKey) => collection.findOne({ _id: id, page }),
    /** The texts that have a version. */
    published: () => collection.distinct("page"),
  };
}

export type LegalPagesRepository = ReturnType<typeof createLegalPagesRepository>;
export type LegalVersionsRepository = ReturnType<typeof createLegalVersionsRepository>;
