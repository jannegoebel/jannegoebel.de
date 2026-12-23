import type { ClientSession, Db, Filter, ObjectId } from "mongodb";
import type { UploadPurpose } from "./purposes.ts";
import type { StoredVariant, UploadDocument, UploadState } from "./schemas.ts";

type Changes = Partial<Pick<UploadDocument, "state" | "failure" | "variants" | "color" | "og">>;

/** Not yet claimed by the cleanup job. */
const notDisposing = { disposing: { $exists: false } } as const;

/** What the cleanup job deletes: released before `releasedBefore`, or never used and idle. */
const disposable = (releasedBefore: Date, idleBefore: Date): Filter<UploadDocument> => ({
  $or: [
    { usage: "released", releasedAt: { $lt: releasedBefore } },
    { usage: "unattached", updatedAt: { $lt: idleBefore } },
  ],
});

export function createUploadsRepository(database: Db) {
  const collection = database.collection<UploadDocument>("uploads");
  /** One document per reference, written by every sync of it. */
  const refs = database.collection<{ _id: string; syncedAt: Date }>("upload-refs");
  return {
    /**
     * Two transactions that sync the same reference both write here, so MongoDB lets only one
     * commit and runs the other again. Otherwise each would read the uploads before the other's
     * change and both images would keep the reference.
     */
    claimRef: async (ref: string, session?: ClientSession) => {
      await refs.updateOne(
        { _id: ref },
        { $set: { syncedAt: new Date() } },
        { upsert: true, session },
      );
    },
    /** The indexes the cleanup job and the references need. */
    prepare: async () => {
      await collection.createIndexes([
        { key: { refs: 1 } },
        { key: { usage: 1, releasedAt: 1 } },
        { key: { usage: 1, updatedAt: 1 } },
      ]);
    },
    findById: (id: ObjectId, session?: ClientSession) =>
      collection.findOne({ _id: id }, { session }),
    findByIds: (ids: ObjectId[], session?: ClientSession) =>
      collection.find({ _id: { $in: ids } }, { session }).toArray(),
    insert: async (document: UploadDocument) => {
      await collection.insertOne(document);
    },
    /** Moves an upload on if it is still in one of the states and not being deleted; else null. */
    transition: (id: ObjectId, from: readonly UploadState[], changes: Changes) =>
      collection.findOneAndUpdate(
        { _id: id, state: { $in: [...from] }, ...notDisposing },
        { $set: { ...changes, updatedAt: new Date() } },
        { returnDocument: "after" },
      ),

    /** Adds `ref` to ready uploads that are not being deleted; returns how many matched. */
    addRef: async (ids: ObjectId[], ref: string, session?: ClientSession) => {
      const { matchedCount } = await collection.updateMany(
        { _id: { $in: ids }, state: "ready", ...notDisposing },
        {
          $addToSet: { refs: ref },
          $set: { usage: "attached", releasedAt: null, updatedAt: new Date() },
        },
        { session },
      );
      return matchedCount;
    },
    /** Removes `ref` from every upload but `keep`; one left without any is released now. */
    removeRef: async (ref: string, keep: ObjectId[], session?: ClientSession) => {
      const remaining = { $setDifference: ["$refs", [ref]] };
      const unused = { $eq: [{ $size: remaining }, 0] };
      await collection.updateMany(
        { refs: ref, _id: { $nin: keep } },
        [
          {
            $set: {
              usage: { $cond: [unused, "released", "$usage"] },
              releasedAt: { $cond: [unused, "$$NOW", "$releasedAt"] },
              refs: remaining,
              updatedAt: "$$NOW",
            },
          },
        ],
        { session },
      );
    },

    findDisposable: (releasedBefore: Date, idleBefore: Date) =>
      collection
        .find(
          { ...disposable(releasedBefore, idleBefore), ...notDisposing },
          { projection: { _id: 1 } },
        )
        .toArray(),
    /** Marks an upload for deletion if it still is disposable; null when it is not. */
    claimDisposable: (id: ObjectId, releasedBefore: Date, idleBefore: Date) =>
      collection.findOneAndUpdate(
        { _id: id, ...disposable(releasedBefore, idleBefore), ...notDisposing },
        { $set: { disposing: true } },
        { returnDocument: "after" },
      ),
    /** Uploads a claim left behind, e.g. because deleting a file failed. */
    findClaimed: () => collection.find({ disposing: true }).toArray(),
    remove: async (id: ObjectId) => {
      await collection.deleteOne({ _id: id, disposing: true });
    },

    findByRef: (ref: string) => collection.find({ refs: ref, ...notDisposing }).toArray(),
    findReady: (purpose?: UploadPurpose) =>
      collection.find({ state: "ready", ...notDisposing, ...(purpose && { purpose }) }).toArray(),
    /** Switches to newly written variants, unless they changed meanwhile; false then. */
    replaceVariants: async (
      upload: UploadDocument,
      next: {
        variantToken: string;
        variants: StoredVariant[];
        color: string | null;
        og: boolean;
      },
    ) => {
      const { matchedCount } = await collection.updateOne(
        { _id: upload._id, variantToken: upload.variantToken, state: "ready", ...notDisposing },
        { $set: { ...next, updatedAt: new Date() } },
      );
      return matchedCount === 1;
    },
  };
}

export type UploadsRepository = ReturnType<typeof createUploadsRepository>;
