import { QUIZ_CORRECT, QUIZ_KINDS } from "@jg/content/quiz";
import { CircleAlert, CircleCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/_shadcn/utils.ts";
import {
  type ImportMode,
  type ImportRow,
  type RowReason,
  rowReasons,
  rowState,
} from "@/lib/modules/quiz-import.ts";

const HEAD = "sticky top-0 z-10 h-10 bg-muted px-2 text-left font-medium text-muted-foreground";
const CELL = "h-11 px-2 py-1";
/** The box scrolls on narrow screens; a question ends with an ellipsis, its cell keeps its width. */
const QUESTION = cn(CELL, "max-w-64 truncate");
const COLORS = { valid: "text-success", duplicate: "text-warning", invalid: "text-destructive" };
const ROWS = { valid: "", duplicate: "bg-warning/5", invalid: "bg-destructive/5" };

/**
 * Each question a file holds, and whether an import takes it over (design system: ImportPreview).
 * The check comes right after the line, so its reason shows on the phone without scrolling.
 */
export function ImportPreview({ rows, mode }: { rows: ImportRow[]; mode: ImportMode }) {
  const { t } = useTranslation();
  const reason = useReasonText();
  const kindOf = (text: string) => {
    const kind = QUIZ_KINDS.find((each) => each === text);
    return kind ? t(`quiz.kinds.${kind}`) : text;
  };
  const rightOf = (text: string) => {
    if (text === "all") return "A–D";
    return (QUIZ_CORRECT as readonly string[]).includes(text) ? text.toUpperCase() : text;
  };

  return (
    <div
      role="region"
      aria-label={t("quiz.import.check")}
      data-scroll-x
      tabIndex={0}
      className="relative max-h-[60dvh] overflow-auto bg-card ring-1 ring-card-ring outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <table className="w-full whitespace-nowrap">
        <thead>
          <tr>
            {[
              t("quiz.import.line"),
              t("quiz.import.check"),
              t("quiz.kind"),
              t("quiz.import.questionIn", { language: "DE" }),
              t("quiz.import.questionIn", { language: "EN" }),
              t("quiz.import.correct"),
            ].map((label) => (
              <th key={label} scope="col" className={HEAD}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const state = rowState(row, mode);
            const Icon = state === "valid" ? CircleCheck : CircleAlert;
            return (
              <tr key={row.line} data-state={state} className={cn("border-t", ROWS[state])}>
                <td className={cn(CELL, "tabular-nums")}>{row.line}</td>
                <td className={cn(CELL, "max-w-72 min-w-28 whitespace-normal", COLORS[state])}>
                  <span className="flex items-center gap-1">
                    <Icon aria-hidden className="size-3 shrink-0" />
                    <span>
                      {state === "invalid"
                        ? rowReasons(row.problems).map(reason).join(", ")
                        : t(`quiz.import.states.${state}`)}
                    </span>
                  </span>
                </td>
                <Cell text={kindOf(row.kind)} className={cn(CELL, "max-w-32 truncate")} />
                <Cell text={row.question.de} className={QUESTION} />
                <Cell text={row.question.en} className={QUESTION} />
                <Cell text={rightOf(row.correct)} className={cn(CELL, "max-w-32 truncate")} />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const Cell = ({ text, className }: { text: string; className: string }) => (
  <td className={className}>{text || <span className="text-muted-foreground">–</span>}</td>
);

function useReasonText() {
  const { t } = useTranslation();
  return (reason: RowReason): string => {
    switch (reason.code) {
      case "version_missing":
        return t(`quiz.import.reasons.version_missing_${reason.language}`);
      case "question_long":
        return t("quiz.import.reasons.question_long", { language: reason.language.toUpperCase() });
      case "answer_missing":
      case "answer_long":
        return t(`quiz.import.reasons.${reason.code}`, {
          letter: reason.letter.toUpperCase(),
          language: reason.language.toUpperCase(),
        });
      default:
        return t(`quiz.import.reasons.${reason.code}`);
    }
  };
}
