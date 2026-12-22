import type { ClientSession, Db } from "mongodb";
import type { NavigationDocument } from "./schemas.ts";

export function createNavigationRepository(database: Db) {
  const collection = database.collection<NavigationDocument>("navigation");
  return {
    get: (session?: ClientSession) => collection.findOne({ _id: "main" }, { session }),
    save: async (document: Omit<NavigationDocument, "_id">, session: ClientSession) => {
      await collection.replaceOne({ _id: "main" }, document, { upsert: true, session });
    },
  };
}

export type NavigationRepository = ReturnType<typeof createNavigationRepository>;
