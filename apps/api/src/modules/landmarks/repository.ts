import type { ClientSession, Db, ObjectId } from "mongodb";
import type { LandmarkDocument, LandmarkInput } from "./schemas.ts";

export function createLandmarksRepository(database: Db) {
  const collection = database.collection<LandmarkDocument>("landmarks");
  return {
    list: () => collection.find().toArray(),
    insert: async (document: LandmarkDocument, session: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    update: (id: ObjectId, input: LandmarkInput, session: ClientSession) =>
      collection.findOneAndUpdate(
        { _id: id },
        { $set: { ...input, updatedAt: new Date() } },
        { returnDocument: "after", session },
      ),
    /** Whether there was one. */
    delete: async (id: ObjectId, session: ClientSession) =>
      (await collection.deleteOne({ _id: id }, { session })).deletedCount === 1,
  };
}

export type LandmarksRepository = ReturnType<typeof createLandmarksRepository>;
