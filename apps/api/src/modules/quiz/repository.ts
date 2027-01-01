import type { ClientSession, Db, Filter, ObjectId } from "mongodb";
import type { QuizQuestionDocument, QuizQuestionQuery } from "./schemas.ts";

export type QuizQuestionChanges = Omit<QuizQuestionDocument, "_id" | "createdAt">;

/** MongoDB reads patterns as PCRE, which does not know every escape of `RegExp.escape`. */
const literally = (text: string) => text.replace(/[\\^$.*+?()[\]{}|]/g, "\\$&");

function filterOf({ search, kind }: Pick<QuizQuestionQuery, "search" | "kind">) {
  const filter: Filter<QuizQuestionDocument> = { ...(kind && { kind }) };
  if (search) {
    const text = { $regex: literally(search), $options: "i" };
    filter.$or = ["question.de", "question.en", "answers.de", "answers.en"].map((path) => ({
      [path]: text,
    }));
  }
  return filter;
}

export function createQuizRepository(database: Db) {
  const collection = database.collection<QuizQuestionDocument>("quiz-questions");
  return {
    prepare: async () => {
      await collection.createIndexes([
        { key: { "keys.de": 1 }, unique: true },
        { key: { "keys.en": 1 }, unique: true },
      ]);
    },
    /** In the order they were added. */
    all: (session?: ClientSession) => collection.find({}, { session }).sort({ _id: 1 }).toArray(),
    /** Newest first, one more than `limit` if there is another page. */
    page: ({
      before,
      limit,
      ...query
    }: Omit<QuizQuestionQuery, "before"> & { before?: ObjectId }) =>
      collection
        .find({ ...filterOf(query), ...(before && { _id: { $lt: before } }) })
        .sort({ _id: -1 })
        .limit(limit + 1)
        .toArray(),
    count: (query: Pick<QuizQuestionQuery, "search" | "kind"> = {}) =>
      collection.countDocuments(filterOf(query)),
    find: (id: ObjectId) => collection.findOne({ _id: id }),
    insert: async (documents: QuizQuestionDocument[], session?: ClientSession) => {
      await collection.insertMany(documents, { session });
    },
    update: (id: ObjectId, changes: QuizQuestionChanges) =>
      collection.findOneAndUpdate({ _id: id }, { $set: changes }, { returnDocument: "after" }),
    /** Whether there was one. */
    delete: async (id: ObjectId) => (await collection.deleteOne({ _id: id })).deletedCount === 1,
    /** How many there were. */
    deleteAll: async (session: ClientSession) =>
      (await collection.deleteMany({}, { session })).deletedCount,
  };
}

export type QuizRepository = ReturnType<typeof createQuizRepository>;
