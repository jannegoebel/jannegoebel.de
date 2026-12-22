import type { Db, ObjectId } from "mongodb";
import type { UploadDocument, UploadState } from "./schemas.ts";

type Changes = Partial<Pick<UploadDocument, "state" | "failure" | "variants" | "color">>;

export function createUploadsRepository(database: Db) {
  const collection = database.collection<UploadDocument>("uploads");
  return {
    findById: (id: ObjectId) => collection.findOne({ _id: id }),
    findByIds: (ids: ObjectId[]) => collection.find({ _id: { $in: ids } }).toArray(),
    insert: async (document: UploadDocument) => {
      await collection.insertOne(document);
    },
    /** Moves an upload on if it is still in one of the states; null when it is not. */
    transition: (id: ObjectId, from: readonly UploadState[], changes: Changes) =>
      collection.findOneAndUpdate(
        { _id: id, state: { $in: [...from] } },
        { $set: { ...changes, updatedAt: new Date() } },
        { returnDocument: "after" },
      ),
  };
}

export type UploadsRepository = ReturnType<typeof createUploadsRepository>;
