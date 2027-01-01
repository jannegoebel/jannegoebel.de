import { QUIZ_KINDS, QUIZ_LEVELS } from "@jg/content/quiz";
import { keepPreviousData, useInfiniteQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { CircleAlert, Download, EllipsisVertical, Plus, Search, Tag, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Alert, AlertDescription, AlertTitle } from "@/components/_shadcn/ui/alert.tsx";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/_shadcn/ui/dropdown-menu.tsx";
import { Field, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { CONTROL } from "@/components/auth/auth-page.tsx";
import { EmptyState } from "@/components/content/empty-state.tsx";
import { LinkList } from "@/components/content/link-list.tsx";
import { LoadError, SkeletonRows } from "@/components/content/list-states.tsx";
import { FilterSelect } from "@/components/form/filter-select.tsx";
import { Page } from "@/components/page.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import { selectPages } from "@/lib/api/client.ts";
import { listQuizQuestionsInfiniteOptions } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { exportQuizQuestions } from "@/lib/api/internal/sdk.gen.ts";
import type { ListQuizQuestionsResponse } from "@/lib/api/internal/types.gen.ts";
import { downloadText } from "@/lib/files.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import {
  MAX_SEARCH,
  type QuizFilter,
  quizFilter,
  rightAnswers,
} from "@/lib/modules/quiz-question.ts";

export const Route = createFileRoute("/_app/quiz/")({
  validateSearch: quizFilter,
  component: QuizPage,
});

/** The search follows this long after the last key. */
const PAUSE = 300;
const TYPES = { csv: "text/csv", json: "application/json" } as const;

/**
 * The questions of the quiz, the newest first, with a search and a filter that live in the address
 * (design system: PageQuizQuestions).
 */
function QuizPage() {
  const { t } = useTranslation();
  const localized = useLocalized();
  const filter = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const [text, setText] = useState(filter.search ?? "");
  const typed = quizFilter({ search: text }).search;

  /** The search this page put into the address itself. */
  const sent = useRef(filter.search);

  const show = (next: QuizFilter) => {
    sent.current = next.search;
    void navigate({ search: next, replace: true });
  };
  useEffect(() => {
    if (typed === filter.search) return;
    const timer = setTimeout(() => show({ ...filter, search: typed }), PAUSE);
    return () => clearTimeout(timer);
  });
  useEffect(() => {
    // Another link changed it, e.g. the one of the sidebar.
    if (filter.search === sent.current) return;
    sent.current = filter.search;
    setText(filter.search ?? "");
  }, [filter.search]);

  const pages = useInfiniteQuery({
    ...listQuizQuestionsInfiniteOptions({ query: filter }),
    // The first page has no `before`; the next ones start after the last question shown.
    initialPageParam: { query: {} },
    getNextPageParam: (last) => last.data.next ?? undefined,
    select: selectPages<ListQuizQuestionsResponse>,
    // The list stays while the next search runs.
    placeholderData: keepPreviousData,
  });
  const first = pages.data?.[0];
  const questions = pages.data?.flatMap((page) => page.questions) ?? [];
  const createLink = (
    <Link
      to="/quiz/new"
      search={filter}
      className={cn(buttonVariants(), "h-control-touch md:h-control")}
    >
      <Plus aria-hidden />
      {t("quiz.create")}
    </Link>
  );

  return (
    <Page
      title={t("nav.quiz")}
      actions={
        first &&
        first.total > 0 && (
          <>
            <QuizMenu />
            {createLink}
          </>
        )
      }
    >
      {!first ? (
        pages.isError ? (
          <LoadError
            title={t("quiz.loadError")}
            text={t("modules.nothingLost")}
            onRetry={() => void pages.refetch()}
          />
        ) : (
          <SkeletonRows />
        )
      ) : first.total === 0 ? (
        <EmptyState
          icon={<Tag />}
          title={t("quiz.emptyTitle")}
          action={
            <div className="flex flex-wrap gap-2">
              {createLink}
              <Link
                to="/quiz/import"
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "h-control-touch md:h-control",
                )}
              >
                <Upload aria-hidden />
                {t("quiz.importAction")}
              </Link>
            </div>
          }
        />
      ) : (
        <>
          {first.total < QUIZ_LEVELS && (
            <Alert variant="warning">
              <CircleAlert aria-hidden />
              <AlertTitle>{t("quiz.few", { count: first.total, needed: QUIZ_LEVELS })}</AlertTitle>
              <AlertDescription>{t("quiz.fewText")}</AlertDescription>
            </Alert>
          )}
          <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1fr)_14rem]">
            <Field>
              <FieldLabel htmlFor="quiz-search" className="font-medium">
                {t("quiz.question")}
              </FieldLabel>
              <div className="relative">
                <Search
                  aria-hidden
                  className="pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground"
                />
                <Input
                  id="quiz-search"
                  type="search"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  autoComplete="off"
                  maxLength={MAX_SEARCH}
                  placeholder={t("quiz.search")}
                  aria-label={t("quiz.search")}
                  className={cn(CONTROL, "pl-8 [&::-webkit-search-cancel-button]:hidden")}
                />
              </div>
            </Field>
            <FilterSelect
              id="quiz-kind"
              label={t("quiz.kind")}
              value={filter.kind}
              options={QUIZ_KINDS.map((kind) => ({ value: kind, label: t(`quiz.kinds.${kind}`) }))}
              onChange={(kind) => show(quizFilter({ kind, search: typed }))}
            />
          </div>
          {questions.length > 0 ? (
            <section
              aria-busy={pages.isPlaceholderData || undefined}
              className="flex flex-col gap-2"
            >
              <h2 className="flex items-center justify-between gap-2 font-medium text-muted-foreground">
                <span>{t("quiz.questions")}</span>
                <span role="status">{first.found}</span>
              </h2>
              <LinkList
                items={questions.map((question) => ({
                  key: question.id,
                  link: { to: "/quiz/$id", params: { id: question.id }, search: filter },
                  title: localized(question.question),
                  text: rightAnswers(question).map(localized).join(" · "),
                  badge: question.kind === "obligatory" && (
                    <Badge variant="secondary">{t("quiz.kinds.obligatory")}</Badge>
                  ),
                }))}
              />
            </section>
          ) : (
            <p role="status" className="text-muted-foreground">
              {t("auditLog.emptyFiltered")}{" "}
              <Link to="/quiz" search={{}} replace className="text-primary-ink underline">
                {t("auditLog.resetFilter")}
              </Link>
            </p>
          )}
          {pages.isError && (
            <LoadError
              title={t("quiz.loadError")}
              text={t("modules.nothingLost")}
              onRetry={() =>
                void (pages.isFetchNextPageError ? pages.fetchNextPage() : pages.refetch())
              }
            />
          )}
          {pages.hasNextPage && !pages.isError && (
            <Button
              variant="outline"
              className="h-control-touch self-center md:h-control"
              disabled={pages.isFetchingNextPage || pages.isPlaceholderData}
              onClick={() => void pages.fetchNextPage()}
            >
              {t("auditLog.loadMore")}
            </Button>
          )}
        </>
      )}
    </Page>
  );
}

/** Import, and every question as a file, whatever the list shows. */
function QuizMenu() {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const navigate = useNavigate();

  async function save(format: "csv" | "json") {
    try {
      const { data } = await exportQuizQuestions({ query: { format }, throwOnError: true });
      downloadText(`quiz.${format}`, data.data.content, TYPES[format]);
    } catch (error) {
      toast.error(translateError(errorCode(error)));
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="outline"
            size="icon"
            className="size-control-touch md:size-control"
            aria-label={t("pages.editor.more")}
          />
        }
      >
        <EllipsisVertical aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuItem onClick={() => void navigate({ to: "/quiz/import" })}>
          <Upload aria-hidden />
          {t("quiz.importAction")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void save("csv")}>
          <Download aria-hidden />
          {t("quiz.exportCsv")}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void save("json")}>
          <Download aria-hidden />
          {t("quiz.exportJson")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
