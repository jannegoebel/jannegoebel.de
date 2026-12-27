import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Skeleton } from "@/components/_shadcn/ui/skeleton.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { LoadError } from "@/components/content/list-states.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { QuestionEditor } from "@/components/quiz/question-editor.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import { selectData } from "@/lib/api/client.ts";
import { getQuizQuestionOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { QuizQuestion } from "@/lib/api/internal/types.gen.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { quizFilter } from "@/lib/modules/quiz-question.ts";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_app/quiz/$id")({
  validateSearch: quizFilter,
  component: QuestionRoute,
});

/** One question. */
function QuestionRoute() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const { id } = Route.useParams();
  const filter = Route.useSearch();
  // The form keeps its own copy, so it starts with a fresh answer; saving an old one would undo a
  // change from another tab.
  const question = useQuery({
    ...getQuizQuestionOptions({ path: { id } }),
    select: selectData,
    refetchOnWindowFocus: false,
    refetchOnMount: "always",
    staleTime: 0,
  });
  // Once open it stays, with what is not saved, whatever a later answer or a lost network says.
  const [opened, setOpened] = useState<QuizQuestion | null>(null);
  const shown = opened?.id === id ? opened : null;
  // After a failed answer the old one is still there, so `data` alone does not say it is fresh.
  const fresh = question.isSuccess && question.isFetchedAfterMount;
  if (!shown && fresh && question.data) setOpened(question.data);

  if (shown) {
    return (
      <EditLanguageProvider>
        <QuestionEditor key={shown.id} question={shown} filter={filter} />
      </EditLanguageProvider>
    );
  }
  if (errorCode(question.error) === "quiz_question_not_found") {
    return (
      <div className="p-4 md:p-6">
        <FormError message={translateError("quiz_question_not_found")} />
      </div>
    );
  }
  if (question.isError) {
    return (
      <div className="p-4 md:p-6">
        <LoadError
          title={t("quiz.loadError")}
          text={translateError(errorCode(question.error))}
          onRetry={() => void question.refetch()}
        />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-4 p-4 md:p-6">
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-96 w-full" />
    </div>
  );
}
