import type { ClientSession, Db, ObjectId } from "mongodb";
import type { ContactMethodDocument, ContactMethodInput } from "./schemas.ts";

export function createContactRepository(database: Db) {
  const collection = database.collection<ContactMethodDocument>("contact-methods");
  return {
    /** In their order; the id decides between two that were added at the same moment. */
    list: (session?: ClientSession) =>
      collection.find({}, { session }).sort({ order: 1, _id: 1 }).toArray(),
    insert: async (document: ContactMethodDocument, session: ClientSession) => {
      await collection.insertOne(document, { session });
    },
    update: (id: ObjectId, input: ContactMethodInput) =>
      collection.findOneAndUpdate(
        { _id: id },
        { $set: { ...input, updatedAt: new Date() } },
        { returnDocument: "after" },
      ),
    setOrder: async (id: ObjectId, order: number, session: ClientSession) => {
      await collection.updateOne({ _id: id }, { $set: { order } }, { session });
    },
    /** Whether there was one. */
    delete: async (id: ObjectId) => (await collection.deleteOne({ _id: id })).deletedCount === 1,
  };
}

export type ContactRepository = ReturnType<typeof createContactRepository>;
