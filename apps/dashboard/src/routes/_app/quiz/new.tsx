import { createFileRoute } from "@tanstack/react-router";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { QuestionEditor } from "@/components/quiz/question-editor.tsx";
import { quizFilter } from "@/lib/modules/quiz-question.ts";

export const Route = createFileRoute("/_app/quiz/new")({
  validateSearch: quizFilter,
  component: NewQuestion,
});

/** The same form as for a question that is there, empty. */
function NewQuestion() {
  return (
    <EditLanguageProvider>
      <QuestionEditor question={null} filter={Route.useSearch()} />
    </EditLanguageProvider>
  );
}
