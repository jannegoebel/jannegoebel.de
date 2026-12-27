import type { ClientSession, MongoClient } from "mongodb";

export type Transaction = <T>(work: (session: ClientSession) => Promise<T>) => Promise<T>;

/**
 * Runs work in a transaction of its own session. MongoDB may run it again when another
 * transaction was in the way, so it only touches the database.
 */
export function createTransaction(client: MongoClient): Transaction {
  return async (work) => {
    const session = client.startSession();
    try {
      return await session.withTransaction(() => work(session));
    } finally {
      await session.endSession();
    }
  };
}
