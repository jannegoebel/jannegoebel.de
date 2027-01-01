import {
  QUIZ_LIMITS,
  type QuizFile,
  type QuizQuestion as QuizQuestionFields,
  questionsToImport,
  quizQuestionKeys,
  readQuizFile,
  writeQuizCsv,
  writeQuizJson,
} from "@jg/content";
import { MongoServerError, ObjectId } from "mongodb";
import { CoreError } from "../../errors/core-errors.ts";
import type { Transaction } from "../../infrastructure/transaction.ts";
import { QuizError } from "./errors.ts";
import type { QuizRepository } from "./repository.ts";
import type {
  PublicQuizQuestions,
  QuizExportFormat,
  QuizImport,
  QuizImportInput,
  QuizImportPreview,
  QuizQuestion,
  QuizQuestionDocument,
  QuizQuestionPage,
  QuizQuestionQuery,
} from "./schemas.ts";

const DUPLICATE_KEY = 11000;

export type QuizDependencies = { transaction: Transaction; questions: QuizRepository };

function parseId(id: string): ObjectId {
  if (!ObjectId.isValid(id)) throw QuizError("quiz_question_not_found");
  return new ObjectId(id);
}

function toDocument(fields: QuizQuestionFields): QuizQuestionDocument {
  const now = new Date();
  return {
    _id: new ObjectId(),
    ...fields,
    keys: quizQuestionKeys(fields.question),
    createdAt: now,
    updatedAt: now,
  };
}

function toQuestion(document: QuizQuestionDocument): QuizQuestion {
  const { _id, keys: _keys, createdAt, updatedAt, ...fields } = document;
  return {
    id: _id.toHexString(),
    ...fields,
    createdAt: createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

/** Turns a clash in a unique index into the error the dashboard shows at the question. */
async function refuseDuplicate<T>(save: Promise<T>): Promise<T> {
  try {
    return await save;
  } catch (error) {
    if (!(error instanceof MongoServerError) || error.code !== DUPLICATE_KEY) throw error;
    const language = error.message.includes("index: keys.de_") ? "de" : "en";
    throw QuizError("quiz_question_duplicate", {
      cause: error,
      issues: [{ path: `question.${language}`, code: "quiz_question_duplicate" }],
    });
  }
}

function decodeFile(file: string): Uint8Array {
  const bytes = Buffer.from(file, "base64");
  if (bytes.byteLength > QUIZ_LIMITS.fileBytes) throw CoreError("payload_too_large");
  return bytes;
}

/** The rows of a file, compared with the questions there are. */
function readRows(bytes: Uint8Array, existing: QuizQuestionDocument[]) {
  const file: QuizFile = readQuizFile(
    bytes,
    existing.map(({ question }) => question),
  );
  if (!file.ok) throw QuizError(`quiz_import_${file.reason}`);
  return file.rows;
}

export function createQuizService({ transaction, questions }: QuizDependencies) {
  return {
    async list({ before, ...query }: QuizQuestionQuery): Promise<QuizQuestionPage> {
      const [documents, found, total] = await Promise.all([
        questions.page({ ...query, ...(before && { before: new ObjectId(before) }) }),
        questions.count(query),
        questions.count(),
      ]);
      const page = documents.slice(0, query.limit).map(toQuestion);
      const next = documents.length > query.limit ? page.at(-1)!.id : null;
      return { questions: page, next, found, total };
    },

    async get(id: string): Promise<QuizQuestion> {
      const document = await questions.find(parseId(id));
      if (!document) throw QuizError("quiz_question_not_found");
      return toQuestion(document);
    },

    async create(input: QuizQuestionFields): Promise<QuizQuestion> {
      const document = toDocument(input);
      if ((await questions.count()) >= QUIZ_LIMITS.questions) throw QuizError("quiz_full");
      await refuseDuplicate(questions.insert([document]));
      return toQuestion(document);
    },

    async update(id: string, input: QuizQuestionFields): Promise<QuizQuestion> {
      const changes = { ...input, keys: quizQuestionKeys(input.question), updatedAt: new Date() };
      const document = await refuseDuplicate(questions.update(parseId(id), changes));
      if (!document) throw QuizError("quiz_question_not_found");
      return toQuestion(document);
    },

    async delete(id: string): Promise<void> {
      if (!(await questions.delete(parseId(id)))) throw QuizError("quiz_question_not_found");
    },

    /** What an import of the file would do; nothing is saved. */
    async previewImport(file: string): Promise<QuizImportPreview> {
      const bytes = decodeFile(file);
      const existing = await questions.all();
      const rows = readRows(bytes, existing);
      return {
        rows: rows.map(({ line, cells, problems, duplicate }) => ({
          line,
          kind: cells.kind,
          correct: cells.correct,
          question: { de: cells.question_de, en: cells.question_en },
          problems,
          duplicate,
        })),
        importable: {
          add: questionsToImport(rows, "add").length,
          replace: questionsToImport(rows, "replace").length,
        },
        existing: existing.length,
      };
    },

    /**
     * Takes over the valid rows of a file, all or none. The file is read again, because the
     * questions may have changed since the preview.
     */
    async import({ file, mode }: QuizImportInput): Promise<QuizImport> {
      const bytes = decodeFile(file);
      return transaction(async (session) => {
        const existing = await questions.all(session);
        const rows = readRows(bytes, existing);
        const documents = questionsToImport(rows, mode).map(toDocument);
        // Else `replace` would leave an empty quiz.
        if (documents.length === 0) throw QuizError("quiz_import_empty");
        if (mode === "add" && existing.length + documents.length > QUIZ_LIMITS.questions) {
          throw QuizError("quiz_full");
        }
        const deleted = mode === "replace" ? await questions.deleteAll(session) : 0;
        await questions.insert(documents, session);
        return { imported: documents.length, deleted };
      });
    },

    /** Every question as a file that an import reads again, in the order they were added. */
    async export(format: QuizExportFormat): Promise<string> {
      const all = await questions.all();
      return format === "csv" ? writeQuizCsv(all) : writeQuizJson(all);
    },

    /** What the website draws its rounds from. */
    async public(): Promise<PublicQuizQuestions> {
      return {
        questions: (await questions.all()).map(({ _id, correct, question, answers }) => ({
          id: _id.toHexString(),
          correct,
          question,
          answers,
        })),
      };
    },
  };
}

export type QuizService = ReturnType<typeof createQuizService>;
