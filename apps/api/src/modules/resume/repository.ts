import type { ClientSession, Db, ObjectId } from "mongodb";
import type { ResumeEntryDocument, ResumeEntryInput } from "./schemas.ts";

export function createResumeRepository(database: Db) {
  const collection = database.collection<ResumeEntryDocument>("resume-entries");
  return {
    list: () => collection.find().toArray(),
    insert: async (document: ResumeEntryDocument, session: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    update: (id: ObjectId, input: ResumeEntryInput, session: ClientSession) =>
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

export type ResumeRepository = ReturnType<typeof createResumeRepository>;
