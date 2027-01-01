import { QUIZ_EXAMPLE, QUIZ_LIMITS, writeQuizCsv } from "@jg/content/quiz";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowLeft,
  Check,
  CircleAlert,
  CircleCheck,
  FileText,
  FileUp,
  LoaderCircle,
} from "lucide-react";
import { type DragEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Badge } from "@/components/_shadcn/ui/badge.tsx";
import { Button, buttonVariants } from "@/components/_shadcn/ui/button.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { ChoiceCards } from "@/components/form/choice-cards.tsx";
import { PlainField } from "@/components/form/plain-field.tsx";
import { Page } from "@/components/page.tsx";
import { ImportPreview } from "@/components/quiz/import-preview.tsx";
import { cn } from "@/lib/_shadcn/utils.ts";
import { errorCode } from "@/lib/api/api-error.ts";
import { importQuizQuestionsMutation } from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import { previewQuizImport } from "@/lib/api/internal/sdk.gen.ts";
import type { QuizImportPreview } from "@/lib/api/internal/types.gen.ts";
import { downloadText, fileToBase64 } from "@/lib/files.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { type ImportMode, megabytes, rowState } from "@/lib/modules/quiz-import.ts";

export const Route = createFileRoute("/_app/quiz/import")({ component: QuizImportPage });

const ACCEPT = ".csv,.json,text/csv,application/json";
const ACTION = "h-control-touch md:h-control-sm";
const BUTTON = "h-control-touch md:h-control";

type State =
  | { step: "choose"; error?: string }
  | { step: "checking"; name: string }
  | { step: "checked"; name: string; file: string; preview: QuizImportPreview };

/**
 * Questions from a file (design system: PageQuizImport): choose it, look at what the API found in
 * it, and take the valid ones over. Until the last step nothing is saved.
 */
function QuizImportPage() {
  const { t, i18n } = useTranslation();
  const translateError = useTranslateError();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const importing = useMutation(importQuizQuestionsMutation());
  const input = useRef<HTMLInputElement>(null);
  const running = useRef<AbortController | null>(null);
  const [state, setState] = useState<State>({ step: "choose" });
  const [mode, setMode] = useState<ImportMode>("add");
  const [asking, setAsking] = useState(false);
  useEffect(() => () => running.current?.abort(), []);

  async function check(file: File) {
    running.current?.abort();
    if (file.size > QUIZ_LIMITS.fileBytes) {
      const size = new Intl.NumberFormat(i18n.language).format(megabytes(file.size));
      return setState({ step: "choose", error: t("quiz.import.tooLarge", { size }) });
    }
    const controller = new AbortController();
    running.current = controller;
    setState({ step: "checking", name: file.name });
    try {
      const content = await fileToBase64(file).catch(() => null);
      if (controller.signal.aborted) return;
      if (content === null) {
        return setState({ step: "choose", error: translateError("quiz_import_unreadable") });
      }
      const { data } = await previewQuizImport({
        body: { file: content },
        signal: controller.signal,
        throwOnError: true,
      });
      if (controller.signal.aborted) return;
      setState({ step: "checked", name: file.name, file: content, preview: data.data });
    } catch (error) {
      if (controller.signal.aborted) return;
      setState({ step: "choose", error: translateError(errorCode(error)) });
    }
  }

  async function takeOver(file: string) {
    try {
      const { data } = await importing.mutateAsync({ body: { file, mode } });
      toast.success(t("quiz.import.done", { count: data.imported }));
      await queryClient.invalidateQueries({ queryKey: [{ _id: "listQuizQuestions" }] });
      void navigate({ to: "/quiz" });
    } catch (error) {
      setAsking(false);
      toast.error(translateError(errorCode(error)));
    }
  }

  const choose = () => input.current?.click();

  return (
    <Page
      title={t("quiz.import.title")}
      width="wide"
      back={
        <Link
          to="/quiz"
          aria-label={t("quiz.back")}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon-sm" }),
            "size-control-touch md:size-control-sm",
          )}
        >
          <ArrowLeft aria-hidden />
        </Link>
      }
      actions={
        <Button
          variant="outline"
          className={BUTTON}
          onClick={() =>
            downloadText(t("quiz.import.exampleFile"), writeQuizCsv(QUIZ_EXAMPLE), "text/csv")
          }
        >
          <FileText aria-hidden />
          {t("quiz.import.example")}
        </Button>
      }
    >
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void check(file);
          event.target.value = "";
        }}
      />
      {state.step === "choose" && (
        <Dropzone error={state.error} onChoose={choose} onFile={(file) => void check(file)} />
      )}
      {state.step === "checking" && (
        <FileRow
          icon={<LoaderCircle className="animate-spin motion-reduce:animate-none" />}
          name={state.name}
          text={t("quiz.import.checking")}
          action={t("imageField.cancel")}
          onAction={() => {
            running.current?.abort();
            setState({ step: "choose" });
          }}
        />
      )}
      {state.step === "checked" && (
        <>
          <FileRow
            icon={<FileText />}
            name={state.name}
            text={t("quiz.import.rows", { count: state.preview.rows.length })}
            action={t("imageField.chooseOther")}
            onAction={choose}
            disabled={importing.isPending}
          />
          <Summary preview={state.preview} mode={mode} />
          <ImportPreview rows={state.preview.rows} mode={mode} />
          <PlainField id="import-mode" label={t("quiz.import.mode")}>
            <ChoiceCards
              id="import-mode"
              label={t("quiz.import.mode")}
              value={mode}
              options={(["add", "replace"] as const).map((each) => ({
                value: each,
                label: t(`quiz.import.modes.${each}`),
                text: t(`quiz.import.modeText.${each}`),
              }))}
              onChange={setMode}
              className="sm:grid-cols-2"
            />
          </PlainField>
          <div className="flex flex-wrap justify-end gap-2">
            <Link to="/quiz" className={cn(buttonVariants({ variant: "outline" }), BUTTON)}>
              {t("imageField.cancel")}
            </Link>
            <Button
              className={BUTTON}
              disabled={state.preview.importable[mode] === 0 || importing.isPending}
              onClick={() =>
                mode === "replace" && state.preview.existing > 0
                  ? setAsking(true)
                  : void takeOver(state.file)
              }
            >
              <Check aria-hidden />
              {t("quiz.import.submit", { count: state.preview.importable[mode] })}
            </Button>
          </div>
          <ActionDialog
            open={asking}
            onOpenChange={setAsking}
            title={t("quiz.import.replaceQuestion", { count: state.preview.existing })}
            description={t("quiz.import.replaceText", {
              deletes: t("quiz.import.deletes", { count: state.preview.existing }),
              adds: t("quiz.import.adds", { count: state.preview.importable.replace }),
            })}
            action={t("quiz.import.modes.replace")}
            destructive
            busy={importing.isPending}
            onAction={() => void takeOver(state.file)}
          />
        </>
      )}
    </Page>
  );
}

function Dropzone({
  error,
  onChoose,
  onFile,
}: {
  error?: string;
  onChoose: () => void;
  onFile: (file: File) => void;
}) {
  const { t } = useTranslation();
  const [dragging, setDragging] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={onChoose}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event: DragEvent) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files[0];
          if (file) onFile(file);
        }}
        data-active={dragging || undefined}
        className={cn(
          "grid min-h-24 w-full place-items-center content-center gap-2 border border-dashed border-input p-4 text-center text-muted-foreground outline-none",
          "hover:border-ring hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-1 focus-visible:ring-ring/50",
          "data-active:border-ring data-active:bg-muted data-active:text-foreground [&_svg]:size-6",
        )}
      >
        <FileUp aria-hidden />
        <span>
          {t("quiz.import.drop")}{" "}
          <span className="text-primary-ink underline underline-offset-4">
            {t("imageField.choose")}
          </span>
        </span>
        <span>{t("quiz.import.rules")}</span>
      </button>
      {error && (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

function FileRow({
  icon,
  name,
  text,
  action,
  onAction,
  disabled,
}: {
  icon: ReactNode;
  name: string;
  text: string;
  action: string;
  onAction: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center gap-2 bg-card px-3 py-2 ring-1 ring-card-ring">
      <span aria-hidden className="shrink-0 [&_svg]:size-4">
        {icon}
      </span>
      <div role="status" className="min-w-0 flex-1">
        <p className="truncate type-ui">{name}</p>
        <p className="text-muted-foreground">{text}</p>
      </div>
      <Button variant="outline" size="sm" className={ACTION} disabled={disabled} onClick={onAction}>
        {action}
      </Button>
    </div>
  );
}

/** How many rows are valid, duplicates and wrong; the last two only if there are any. */
function Summary({ preview, mode }: { preview: QuizImportPreview; mode: ImportMode }) {
  const { t } = useTranslation();
  const states = preview.rows.map((row) => rowState(row, mode));
  const count = (state: (typeof states)[number]) => states.filter((each) => each === state).length;
  const valid = count("valid");
  const duplicates = count("duplicate");
  const errors = count("invalid");
  return (
    <div className="flex flex-wrap gap-2">
      <Badge variant={valid > 0 ? "success" : "draft"}>
        <CircleCheck aria-hidden />
        {t("quiz.import.valid", { count: valid })}
      </Badge>
      {duplicates > 0 && (
        <Badge variant="warning">
          <CircleAlert aria-hidden />
          {t("quiz.import.duplicates", { count: duplicates })}
        </Badge>
      )}
      {errors > 0 && (
        <Badge variant="destructive">
          <CircleAlert aria-hidden />
          {t("quiz.import.errors", { count: errors })}
        </Badge>
      )}
    </div>
  );
}
