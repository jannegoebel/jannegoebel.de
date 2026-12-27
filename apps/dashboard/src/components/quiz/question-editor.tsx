import { QUIZ_KINDS, QUIZ_LIMITS } from "@jg/content/quiz";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, EllipsisVertical, Trash2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";
import { EditorBar } from "@/components/content/editor-bar.tsx";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { ChoiceCards } from "@/components/form/choice-cards.tsx";
import { DeleteDialog } from "@/components/form/delete-dialog.tsx";
import { FieldLock } from "@/components/form/field-lock.tsx";
import { LeaveDialog } from "@/components/form/leave-dialog.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { SaveState } from "@/components/form/save-state.tsx";
import { fieldId } from "@/components/pages/editor/fields.ts";
import { BAR_BUTTON, BAR_ICON } from "@/components/pages/editor/layout.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import {
  createQuizQuestionMutation,
  deleteQuizQuestionMutation,
  updateQuizQuestionMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { QuizQuestion } from "@/lib/api/internal/types.gen.ts";
import { useFormProblems } from "@/lib/form/use-form-problems.ts";
import { useManualSave, useSaveShortcut } from "@/lib/form/use-manual-save.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import {
  type QuestionForm,
  questionForm,
  questionInput,
  questionProblems,
  type QuizFilter,
} from "@/lib/modules/quiz-question.ts";
import { AnswersField } from "./answers-field.tsx";

/**
 * A quiz question, or the form for a new one (design system: PageQuizQuestion). There is no draft:
 * "Save" checks everything and the quiz asks it at once. A new one leads back to the list.
 */
export function QuestionEditor({
  question,
  filter,
}: {
  question: QuizQuestion | null;
  /** What the list showed, to lead back to it. */
  filter: QuizFilter;
}) {
  const { t } = useTranslation();
  const localized = useLocalized();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation(createQuizQuestionMutation());
  const update = useMutation(updateQuizQuestionMutation());
  const remove = useMutation(deleteQuizQuestionMutation());
  const [form, setForm] = useState(() => questionForm(question));
  const [deleting, setDeleting] = useState(false);
  const problems = useFormProblems();
  const { errors } = problems;
  const { dirty, saving, saved, release, blocker, save: start } = useManualSave(form, send);
  // Every page of every filter.
  const refresh = () => queryClient.invalidateQueries({ queryKey: [{ _id: "listQuizQuestions" }] });
  const list = { to: "/quiz", search: filter } as const;
  const name =
    localized(form.question).trim() || (question ? localized(question.question) : t("quiz.new"));

  const change = (next: Partial<QuestionForm>, ...paths: string[]) => {
    setForm((current) => ({ ...current, ...next }));
    problems.clear(...paths);
  };

  async function send(sent: QuestionForm) {
    const body = questionInput(sent);
    try {
      if (question) {
        await update.mutateAsync({ path: { id: question.id }, body });
        void refresh();
      } else {
        await create.mutateAsync({ body });
        release();
        toast.success(t("quiz.created"));
        await refresh();
        // Without the filter, which might hide it.
        void navigate({ to: "/quiz" });
      }
      return true;
    } catch (error) {
      problems.fail(error);
      return false;
    }
  }

  function save() {
    if (!dirty || saving) return;
    const found = questionProblems(form);
    if (found.length > 0) problems.show(found);
    else start();
  }
  useSaveShortcut(save);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <EditorBar
        title={name}
        back={
          <Link
            {...list}
            aria-label={t("quiz.back")}
            className={cn(
              "inline-flex shrink-0 items-center justify-center hover:bg-muted",
              BAR_ICON,
            )}
          >
            <ArrowLeft aria-hidden className="size-4" />
          </Link>
        }
      >
        <SaveState saving={saving} dirty={dirty} saved={saved} />
        {question && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  variant="outline"
                  size="icon-sm"
                  className={BAR_ICON}
                  aria-label={t("pages.editor.more")}
                />
              }
            >
              <EllipsisVertical aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem variant="destructive" onClick={() => setDeleting(true)}>
                <Trash2 aria-hidden />
                {t("modules.delete")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <Button size="sm" className={BAR_BUTTON} disabled={!dirty || saving} onClick={save}>
          {t("quiz.save")}
        </Button>
      </EditorBar>

      {/* `relative` keeps hidden inputs inside, as in the shell. */}
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <FieldLock
          // One that exists stays open and keeps what is typed in the meantime.
          locked={saving && !question}
          className="@container mx-auto w-full max-w-[80ch] p-4 md:p-6"
        >
          <div className="flex flex-col gap-4">
            <PlainField id={fieldId("kind")} label={t("quiz.kind")}>
              <ChoiceCards
                id={fieldId("kind")}
                label={t("quiz.kind")}
                value={form.kind}
                options={QUIZ_KINDS.map((kind) => ({
                  value: kind,
                  label: t(`quiz.kinds.${kind}`),
                  text: t(`quiz.kindText.${kind}`),
                }))}
                onChange={(kind) => change({ kind }, "correct")}
                className="@min-[30rem]:grid-cols-2"
              />
            </PlainField>
            <LocalizedField
              id={fieldId("question")}
              label={t("quiz.question")}
              value={form.question}
              onChange={(question) => change({ question }, "question")}
              errors={problems.localized("question")}
              rows={2}
              maxLength={QUIZ_LIMITS.question}
            />
            <AnswersField
              answers={form.answers}
              right={form.right}
              all={form.kind === "obligatory"}
              onAnswer={(index, answer) =>
                change({ answers: form.answers.with(index, answer) }, `answers.${index}`)
              }
              onRight={(right) => change({ right }, "correct")}
              errors={errors}
            />
          </div>
        </FieldLock>
      </div>

      {question && (
        <DeleteDialog
          open={deleting}
          title={t("quiz.deleteQuestion")}
          text={t("quiz.deleteText", { name })}
          onClose={() => setDeleting(false)}
          onDelete={async () => {
            await remove.mutateAsync({ path: { id: question.id } });
            release();
            toast.success(t("quiz.deleted"));
            await refresh();
            void navigate(list);
          }}
        />
      )}
      <LeaveDialog
        open={blocker.status === "blocked"}
        title={t("quiz.leaveQuestion")}
        text={t("quiz.leaveText", { name })}
        onStay={() => blocker.reset?.()}
        onLeave={() => blocker.proceed?.()}
      />
    </div>
  );
}
