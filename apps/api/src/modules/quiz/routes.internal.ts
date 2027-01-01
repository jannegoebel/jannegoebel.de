import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { CoreError } from "../../errors/core-errors.ts";
import { errorResponses, ResultSchemaOf, success } from "../../schemas/result.ts";
import { clientOf } from "../audit/client.ts";
import { QuizError } from "./errors.ts";
import {
  QUIZ_IMPORT_BODY_LIMIT,
  QuizExportQuerySchema,
  QuizExportSchema,
  QuizImportInputSchema,
  QuizImportPreviewInputSchema,
  QuizImportPreviewSchema,
  QuizImportSchema,
  QuizQuestionInputSchema,
  QuizQuestionPageSchema,
  QuizQuestionParamsSchema,
  QuizQuestionQuerySchema,
  QuizQuestionSchema,
} from "./schemas.ts";

const read = CoreError.only("unauthorized");
const write = CoreError.only("unauthorized", "forbidden");
const notFound = QuizError.only("quiz_question_not_found");
const duplicate = QuizError.only("quiz_question_duplicate");
const full = QuizError.only("quiz_full");
const importErrors = errorResponses(
  write,
  CoreError.only("payload_too_large"),
  full,
  QuizError.only("quiz_import_unreadable", "quiz_import_empty", "quiz_import_too_many"),
);

export const quizInternalRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/quiz/questions",
    {
      config: { access: "user" },
      schema: {
        operationId: "listQuizQuestions",
        tags: ["Quiz"],
        summary: "The questions of the quiz, newest first, one page at a time",
        querystring: QuizQuestionQuerySchema,
        response: { 200: ResultSchemaOf(QuizQuestionPageSchema), ...errorResponses(read) },
      },
    },
    async (request) => success(await app.quiz.list(request.query)),
  );

  app.get(
    "/quiz/questions/:id",
    {
      config: { access: "user" },
      schema: {
        operationId: "getQuizQuestion",
        tags: ["Quiz"],
        summary: "One question",
        params: QuizQuestionParamsSchema,
        response: { 200: ResultSchemaOf(QuizQuestionSchema), ...errorResponses(read, notFound) },
      },
    },
    async (request) => success(await app.quiz.get(request.params.id)),
  );

  app.post(
    "/quiz/questions",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "createQuizQuestion",
        tags: ["Quiz"],
        summary: "Add a question; the quiz asks it at once",
        body: QuizQuestionInputSchema,
        response: {
          200: ResultSchemaOf(QuizQuestionSchema),
          ...errorResponses(write, duplicate, full),
        },
      },
    },
    async (request) => success(await app.quiz.create(request.body), "quiz_question_created"),
  );

  app.put(
    "/quiz/questions/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "updateQuizQuestion",
        tags: ["Quiz"],
        summary: "Replace a question; the quiz asks it at once",
        params: QuizQuestionParamsSchema,
        body: QuizQuestionInputSchema,
        response: {
          200: ResultSchemaOf(QuizQuestionSchema),
          ...errorResponses(write, notFound, duplicate),
        },
      },
    },
    async (request) =>
      success(await app.quiz.update(request.params.id, request.body), "quiz_question_updated"),
  );

  app.delete(
    "/quiz/questions/:id",
    {
      config: { access: "user", purgesWebsite: true },
      schema: {
        operationId: "deleteQuizQuestion",
        tags: ["Quiz"],
        summary: "Delete a question",
        params: QuizQuestionParamsSchema,
        response: { 200: ResultSchemaOf(z.null()), ...errorResponses(write, notFound) },
      },
    },
    async (request) => {
      await app.quiz.delete(request.params.id);
      await app.audit.record({ type: "quiz_question.deleted", client: clientOf(request) });
      return success(null, "quiz_question_deleted");
    },
  );

  app.post(
    "/quiz/import/preview",
    {
      config: { access: "user" },
      bodyLimit: QUIZ_IMPORT_BODY_LIMIT,
      schema: {
        operationId: "previewQuizImport",
        tags: ["Quiz"],
        summary: "Check every row of a file; nothing is saved",
        body: QuizImportPreviewInputSchema,
        response: { 200: ResultSchemaOf(QuizImportPreviewSchema), ...importErrors },
      },
    },
    async (request) => success(await app.quiz.previewImport(request.body.file)),
  );

  app.post(
    "/quiz/import",
    {
      config: { access: "user", purgesWebsite: true },
      bodyLimit: QUIZ_IMPORT_BODY_LIMIT,
      schema: {
        operationId: "importQuizQuestions",
        tags: ["Quiz"],
        summary: "Take over the valid rows of a file, all or none",
        body: QuizImportInputSchema,
        response: { 200: ResultSchemaOf(QuizImportSchema), ...importErrors },
      },
    },
    async (request) => {
      const result = await app.quiz.import(request.body);
      await app.audit.record({ type: "quiz.imported", client: clientOf(request) });
      return success(result, "quiz_imported");
    },
  );

  app.get(
    "/quiz/export",
    {
      config: { access: "user" },
      schema: {
        operationId: "exportQuizQuestions",
        tags: ["Quiz"],
        summary: "Every question as a file that an import reads again",
        querystring: QuizExportQuerySchema,
        response: { 200: ResultSchemaOf(QuizExportSchema), ...errorResponses(read) },
      },
    },
    async (request) => success({ content: await app.quiz.export(request.query.format) }),
  );
};
