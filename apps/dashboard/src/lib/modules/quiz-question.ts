import {
  QUIZ_ANSWER_LETTERS,
  QUIZ_KINDS,
  type QuizAnswerLetter,
  type QuizKind,
} from "@jg/content/quiz";
import type { Localized } from "@jg/content/plain";
import type { QuizQuestion, QuizQuestionFieldsInput } from "../api/internal/types.gen.ts";
import type { SaveProblem } from "../content/autosave.ts";
import { localizedProblems } from "./problems.ts";

/** The API searches for this many characters. */
export const MAX_SEARCH = 100;

/** What the list shows; it lives in the address, also of a question, so "back" keeps it. */
export type QuizFilter = { search?: string; kind?: QuizKind };

export function quizFilter(address: Record<string, unknown>): QuizFilter {
  // The router reads `?search=1989` as a number.
  const search = ["string", "number"].includes(typeof address.search) ? `${address.search}` : "";
  const kind = QUIZ_KINDS.find((each) => each === address.kind);
  return {
    ...(search.trim() && { search: search.trim().slice(0, MAX_SEARCH) }),
    ...(kind && { kind }),
  };
}

/** A quiz question as the form holds it. */
export type QuestionForm = {
  kind: QuizKind;
  /** The right answer of a normal question; kept while the kind is another one. */
  right: QuizAnswerLetter | null;
  question: Localized<string>;
  /** Four, A to D. */
  answers: Localized<string>[];
};

const EMPTY = { de: "", en: "" };

export function questionForm(question: QuizQuestion | null): QuestionForm {
  return {
    kind: question?.kind ?? "normal",
    right: question && question.correct !== "all" ? question.correct : null,
    question: question?.question ?? EMPTY,
    answers: question?.answers ?? QUIZ_ANSWER_LETTERS.map(() => EMPTY),
  };
}

const trimmed = ({ de, en }: Localized<string>) => ({ de: de.trim(), en: en.trim() });

/** For a form without problems. */
export function questionInput({
  kind,
  right,
  question,
  answers,
}: QuestionForm): QuizQuestionFieldsInput {
  return {
    kind,
    correct: kind === "obligatory" ? "all" : right!,
    question: trimmed(question),
    answers: answers.map(trimmed) as QuizQuestionFieldsInput["answers"],
  };
}

/** What the API would refuse, by its paths and in the order of the form. */
export function questionProblems({ kind, right, question, answers }: QuestionForm): SaveProblem[] {
  return [
    ...localizedProblems("question", question, true),
    ...answers.flatMap((answer, index) => localizedProblems(`answers.${index}`, answer, true)),
    ...(kind === "normal" && right === null ? [{ path: "correct", code: "correct_missing" }] : []),
  ];
}

/** The right answers of a question, one or all four. */
export const rightAnswers = ({ correct, answers }: QuizQuestion): Localized<string>[] =>
  correct === "all" ? answers : [answers[QUIZ_ANSWER_LETTERS.indexOf(correct)]!];
