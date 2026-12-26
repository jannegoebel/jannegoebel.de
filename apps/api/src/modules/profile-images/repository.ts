import type { ClientSession, Db, ObjectId } from "mongodb";
import type { ProfileImageDocument } from "./schemas.ts";

export function createProfileImagesRepository(database: Db) {
  const collection = database.collection<ProfileImageDocument>("profile-images");
  return {
    /** Newest first. */
    list: () => collection.find().sort({ createdAt: -1, _id: -1 }).toArray(),
    /** Adds it, or returns the one that is there already. */
    add: async (id: ObjectId, session: ClientSession): Promise<ProfileImageDocument> =>
      // With `upsert` there always is one afterwards.
      (await collection.findOneAndUpdate(
        { _id: id },
        { $setOnInsert: { createdAt: new Date() } },
        { upsert: true, returnDocument: "after", session },
      ))!,
    /** Whether there was one. */
    delete: async (id: ObjectId, session: ClientSession) =>
      (await collection.deleteOne({ _id: id }, { session })).deletedCount === 1,
  };
}

export type ProfileImagesRepository = ReturnType<typeof createProfileImagesRepository>;
