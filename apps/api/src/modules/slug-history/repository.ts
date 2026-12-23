import type { Language } from "@jg/content";
import type { ClientSession, Db, ObjectId } from "mongodb";

/**
 * An address a collection or page had: the website answers it with 301 to where the target is
 * now. A collection's slug is the first path segment; a page's is unique within its collection
 * (`scope`).
 */
export type SlugHistoryDocument = {
  _id: ObjectId;
  kind: "collection" | "page";
  language: Language;
  /** The collection a page's slug belongs to; null for collections. */
  scope: ObjectId | null;
  slug: string;
  target: ObjectId;
  createdAt: Date;
};

export type PreviousSlug = Pick<SlugHistoryDocument, "kind" | "language" | "scope" | "slug">;

export function createSlugHistoryRepository(database: Db) {
  const collection = database.collection<SlugHistoryDocument>("slug-history");
  return {
    prepare: async () => {
      await collection.createIndexes([
        { key: { kind: 1, scope: 1, language: 1, slug: 1 }, unique: true },
        { key: { target: 1 } },
      ]);
    },
    /** Notes an old address; an older entry for the same address is replaced. */
    record: async (entry: PreviousSlug & { target: ObjectId }, session: ClientSession) => {
      const { kind, scope, language, slug } = entry;
      await collection.updateOne(
        { kind, scope, language, slug },
        { $set: { target: entry.target, createdAt: new Date() } },
        { upsert: true, session },
      );
    },
    /** Frees an address that something now has as its own: the new owner wins. */
    release: async (entry: PreviousSlug, session: ClientSession) => {
      await collection.deleteOne(entry, { session });
    },
    /** Where an old address leads now, if anywhere. */
    find: ({ kind, scope, language, slug }: PreviousSlug) =>
      collection.findOne({ kind, scope, language, slug }),
    listFor: (target: ObjectId) => collection.find({ target }).sort({ createdAt: -1 }).toArray(),
    remove: (id: ObjectId, target: ObjectId) => collection.findOneAndDelete({ _id: id, target }),
    removeFor: (target: ObjectId, session: ClientSession) =>
      collection.deleteMany({ target }, { session }),
  };
}

export type SlugHistoryRepository = ReturnType<typeof createSlugHistoryRepository>;
