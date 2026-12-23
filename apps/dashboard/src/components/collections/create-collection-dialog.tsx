import { LANGUAGES, type Language, type Localized, slugify } from "@jg/content/plain";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { RadioGroup, RadioGroupItem } from "@/components/_shadcn/ui/radio-group.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { missingLanguages } from "@/lib/content/localized.ts";
import { FormError } from "@/components/form/form-error.tsx";
import { ApiError, errorCode } from "@/lib/api/api-error.ts";
import {
  createCollectionMutation,
  getNavigationQueryKey,
  listCollectionsQueryKey,
  updateCollectionMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { CollectionType } from "@/lib/api/internal/types.gen.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { cn } from "@/lib/_shadcn/utils.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";

const EMPTY = { de: "", en: "" };

/** Errors of the API by field and language, e.g. `slug.en`. */
type FieldErrors = Partial<Record<"label" | "slug", Partial<Record<Language, string>>>>;

export function CreateCollectionDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const localized = useLocalized();
  const [type, setType] = useState<CollectionType>("multiton");
  const [label, setLabel] = useState<Localized<string>>(EMPTY);
  const [slug, setSlug] = useState<Localized<string>>(EMPTY);
  // A slug follows its label until it is typed by hand.
  const [typed, setTyped] = useState<Record<Language, boolean>>({ de: false, en: false });
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const create = useMutation(createCollectionMutation());
  const show = useMutation(updateCollectionMutation());
  const key = slugify(label.de);

  const changeLabel = (next: Localized<string>) => {
    setLabel(next);
    setErrors(({ label: _, ...rest }) => rest);
    setSlug(
      (current) =>
        Object.fromEntries(
          LANGUAGES.map((language) => [
            language,
            typed[language] ? current[language] : slugify(next[language]),
          ]),
        ) as Localized<string>,
    );
  };
  const changeSlug = (next: Localized<string>) => {
    setTyped((current) => ({
      ...current,
      ...Object.fromEntries(
        LANGUAGES.filter((language) => next[language] !== slug[language]).map((language) => [
          language,
          true,
        ]),
      ),
    }));
    setSlug(next);
    setErrors(({ slug: _, ...rest }) => rest);
  };

  const submit = async () => {
    setChecked(true);
    setFormError(null);
    if (missingLanguages(label, true).length > 0 || missingLanguages(slug, true).length > 0) return;
    try {
      const { data } = await create.mutateAsync({
        body: { type, label: trimmed(label), slug: trimmed(slug) },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: listCollectionsQueryKey() }),
        queryClient.invalidateQueries({ queryKey: getNavigationQueryKey() }),
      ]);
      onClose();
      void navigate({ to: "/collections/$id/settings", params: { id: data.id } });
      toast.success(t("collections.created", { label: localized(data.label) }), {
        description: t("collections.createdHidden"),
        action: {
          label: t("collections.show"),
          onClick: () =>
            show.mutate(
              { path: { id: data.id }, body: { visible: true } },
              {
                onSuccess: () => {
                  void queryClient.invalidateQueries({ queryKey: listCollectionsQueryKey() });
                  void queryClient.invalidateQueries({ queryKey: getNavigationQueryKey() });
                },
                onError: (failure) => toast.error(translateError(errorCode(failure))),
              },
            ),
        },
      });
    } catch (error) {
      const issues = error instanceof ApiError ? error.issues : [];
      const next: FieldErrors = {};
      for (const { path, code } of issues) {
        // The key comes from the German label, so its problems show there.
        const [field, language] = (path === "key" ? "label.de" : path).split(".") as [
          keyof FieldErrors,
          Language,
        ];
        if ((field === "label" || field === "slug") && LANGUAGES.includes(language)) {
          next[field] = { ...next[field], [language]: issueText(code) };
        }
      }
      setErrors(next);
      if (Object.keys(next).length === 0) setFormError(translateError(errorCode(error)));
    }
  };

  return (
    <ActionDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t("collections.createTitle")}
      description={t("collections.createText")}
      action={t("collections.createAction")}
      busy={create.isPending}
      onAction={() => void submit()}
      className="max-w-[min(32rem,calc(100%-2rem))]"
    >
      <RadioGroup
        value={type}
        onValueChange={(next) => setType(next as CollectionType)}
        aria-label={t("collections.type")}
        className="grid gap-2 sm:grid-cols-2"
      >
        {(["singleton", "multiton"] as const).map((choice) => (
          <label
            key={choice}
            className={cn(
              "grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 border p-3",
              type === choice && "ring-2 ring-primary",
            )}
          >
            <RadioGroupItem value={choice} className="mt-0.5" />
            <span className="type-ui">{t(`collections.types.${choice}`)}</span>
            <span className="col-start-2 text-muted-foreground">
              {t(`collections.typeText.${choice}`)}
            </span>
          </label>
        ))}
      </RadioGroup>
      <LocalizedField
        id="collection-label"
        label={t("collections.label")}
        value={label}
        onChange={changeLabel}
        required
        checked={checked}
        maxLength={60}
        errors={errors.label}
      />
      <LocalizedField
        id="collection-slug"
        label={t("collections.slug")}
        value={slug}
        onChange={changeSlug}
        required
        checked={checked}
        maxLength={80}
        errors={errors.slug}
        description={
          key ? t("collections.slugFromLabel", { key }) : t("collections.slugFromLabelNoKey")
        }
      />
      <FormError message={formError} />
    </ActionDialog>
  );
}

function trimmed(value: Localized<string>): Localized<string> {
  return { de: value.de.trim(), en: value.en.trim() };
}
