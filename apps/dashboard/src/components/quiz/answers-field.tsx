import type { Localized } from "@jg/content/plain";
import { LANGUAGES } from "@jg/content/plain";
import { QUIZ_ANSWER_LETTERS, QUIZ_LIMITS, type QuizAnswerLetter } from "@jg/content/quiz";
import { useTranslation } from "react-i18next";
import { Checkbox } from "@/components/_shadcn/ui/checkbox.tsx";
import { Field, FieldError } from "@/components/_shadcn/ui/field.tsx";
import { Input } from "@/components/_shadcn/ui/input.tsx";
import { RadioGroup, RadioGroupItem } from "@/components/_shadcn/ui/radio-group.tsx";
import { CONTROL, FIELD_HEAD } from "@/components/auth/auth-page.tsx";
import { useEditLanguage } from "@/components/content/edit-language-context.ts";
import { LanguageTabs } from "@/components/content/localized-field.tsx";
import { type FieldErrors, fieldId } from "@/components/pages/editor/fields.ts";
import { missingLanguages } from "@/lib/content/localized.ts";

const ID = fieldId("answers");
const ERROR_ID = `${ID}-error`;
/** Beside each answer, as high as its input. */
const RIGHT = "grid h-control-touch cursor-pointer place-items-center md:h-control";

/**
 * The four answers of a question (design system: AnswersField), and beside each whether it is
 * right: one of them, or all, which leaves nothing to choose. The tabs count for all four.
 */
export function AnswersField({
  answers,
  right,
  all,
  onAnswer,
  onRight,
  errors,
}: {
  answers: Localized<string>[];
  right: QuizAnswerLetter | null;
  /** All four are right. */
  all: boolean;
  onAnswer: (index: number, answer: Localized<string>) => void;
  onRight: (letter: QuizAnswerLetter) => void;
  errors: FieldErrors;
}) {
  const { t } = useTranslation();
  const { language } = useEditLanguage();

  /** What an answer's language lacks: found on saving, or because only the other one is there. */
  const problem = (index: number, each: "de" | "en") =>
    errors[`answers.${index}.${each}`] ??
    (missingLanguages(answers[index]!, false).includes(each)
      ? t(`localized.missing.${each}`)
      : undefined);
  const first = (each: "de" | "en") =>
    answers.map((_, index) => problem(index, each)).find((text) => text !== undefined);
  // The language shown first, then the other one, which only its tab would show otherwise.
  const answer = first(language) ?? first(language === "de" ? "en" : "de");
  const text = [answer, errors.correct].filter((each) => each !== undefined).join(" ");
  const found = Object.keys(errors).some(
    (path) => path === "correct" || path.startsWith("answers."),
  );

  return (
    <Field
      aria-labelledby={`${ID}-label`}
      data-invalid={found || undefined}
      className="col-span-full"
    >
      <div className={FIELD_HEAD}>
        <span id={`${ID}-label`} className="font-medium">
          {t("quiz.answers")}
        </span>
        <LanguageTabs
          label={t("quiz.answers")}
          marked={LANGUAGES.filter((each) => first(each) !== undefined)}
        />
      </div>
      {/* The field turns red as a whole; only the answer that is wrong should. */}
      <div className="grid grid-cols-[minmax(0,1fr)_4rem] gap-2 text-foreground">
        <span aria-hidden className="col-start-2 text-center text-muted-foreground">
          {t("quiz.right")}
        </span>
        <div className="col-start-1 flex flex-col gap-2">
          {QUIZ_ANSWER_LETTERS.map((letter, index) => {
            const invalid = errors[`answers.${index}.${language}`] !== undefined;
            return (
              <div key={letter} className="flex items-center gap-2">
                <span aria-hidden className="w-4 shrink-0 font-medium">
                  {letter.toUpperCase()}
                </span>
                <Input
                  id={fieldId(`answers.${index}`)}
                  value={answers[index]![language]}
                  onChange={(event) =>
                    onAnswer(index, { ...answers[index]!, [language]: event.target.value })
                  }
                  lang={language}
                  maxLength={QUIZ_LIMITS.answer}
                  aria-label={t("quiz.answer", { letter: letter.toUpperCase() })}
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? ERROR_ID : undefined}
                  className={CONTROL}
                />
              </div>
            );
          })}
        </div>
        {all ? (
          <div className="flex flex-col gap-2">
            {QUIZ_ANSWER_LETTERS.map((letter) => (
              <span key={letter} className={RIGHT}>
                <Checkbox
                  checked
                  disabled
                  aria-label={t("quiz.rightAnswer", { letter: letter.toUpperCase() })}
                />
              </span>
            ))}
          </div>
        ) : (
          <RadioGroup
            value={right}
            onValueChange={(next) => onRight(next as QuizAnswerLetter)}
            aria-label={t("quiz.right")}
            aria-invalid={errors.correct !== undefined || undefined}
            aria-describedby={errors.correct === undefined ? undefined : ERROR_ID}
          >
            {QUIZ_ANSWER_LETTERS.map((letter, index) => (
              <label key={letter} className={RIGHT}>
                <RadioGroupItem
                  id={index === 0 ? fieldId("correct") : undefined}
                  value={letter}
                  aria-label={t("quiz.rightAnswer", { letter: letter.toUpperCase() })}
                />
              </label>
            ))}
          </RadioGroup>
        )}
      </div>
      <FieldError id={ERROR_ID} className={found ? undefined : "text-warning"}>
        {text}
      </FieldError>
    </Field>
  );
}
