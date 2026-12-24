import type { Language, Localized } from "@jg/content/plain";
import { LANGUAGES } from "@jg/content/plain";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { Field, FieldLabel } from "@/components/_shadcn/ui/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/_shadcn/ui/select.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { FIELD_HEAD, SELECT_CONTROL } from "@/components/auth/auth-page.tsx";
import { EditLanguageProvider } from "@/components/content/edit-language.tsx";
import { LocalizedField } from "@/components/content/localized-field.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  createSubpageMutation,
  listCollectionsQueryKey,
  listSubpagesQueryKey,
  listTemplatesOptions,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Page } from "@/lib/api/internal/types.gen.ts";
import { issuesOf } from "@/lib/content/collection-cache.ts";
import { missingLanguages } from "@/lib/content/localized.ts";
import { useIssueText } from "@/lib/form/server-errors.ts";
import { useLocalized } from "@/lib/i18n/localized.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

const EMPTY_TEMPLATE = "empty";

/** "Create subpage": the title in both languages and, if the collection has any, a template. */
export function CreateSubpageDialog({
  collectionId,
  open,
  onClose,
  onCreated,
}: {
  collectionId: string;
  open: boolean;
  onClose: () => void;
  onCreated: (page: Page) => void;
}) {
  if (!open) return null;
  return (
    <EditLanguageProvider>
      <Dialog collectionId={collectionId} onClose={onClose} onCreated={onCreated} />
    </EditLanguageProvider>
  );
}

function Dialog({
  collectionId,
  onClose,
  onCreated,
}: {
  collectionId: string;
  onClose: () => void;
  onCreated: (page: Page) => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const localized = useLocalized();
  const queryClient = useQueryClient();
  const templates = useQuery({
    ...listTemplatesOptions({ path: { id: collectionId } }),
    select: (result) => result.data,
  });
  const [title, setTitle] = useState<Localized<string>>({ de: "", en: "" });
  const [template, setTemplate] = useState(EMPTY_TEMPLATE);
  const [checked, setChecked] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Language, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const create = useMutation(createSubpageMutation());

  const submit = async () => {
    setChecked(true);
    setFormError(null);
    if (missingLanguages(title, true).length > 0) return;
    try {
      const { data } = await create.mutateAsync({
        path: { id: collectionId },
        body: {
          title: { de: title.de.trim(), en: title.en.trim() },
          ...(template !== EMPTY_TEMPLATE && { template }),
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: listSubpagesQueryKey({ path: { id: collectionId } }),
        }),
        queryClient.invalidateQueries({ queryKey: listCollectionsQueryKey() }),
      ]);
      toast.success(t("pages.created", { title: localized(data.draft.meta.title) }));
      onCreated(data);
    } catch (error) {
      const next = Object.fromEntries(
        LANGUAGES.flatMap((language) => {
          const code = issuesOf(error).get(`title.${language}`);
          return code ? [[language, issueText(code)]] : [];
        }),
      );
      setErrors(next);
      if (Object.keys(next).length === 0) setFormError(translateError(errorCode(error)));
    }
  };

  const items = {
    [EMPTY_TEMPLATE]: t("pages.emptyTemplate"),
    ...Object.fromEntries((templates.data ?? []).map(({ id, name }) => [id, name])),
  };

  return (
    <ActionDialog
      open
      onOpenChange={(next) => !next && onClose()}
      title={t("pages.createTitle")}
      description={t("pages.createText")}
      action={t("pages.createAction")}
      busy={create.isPending}
      onAction={() => void submit()}
    >
      <LocalizedField
        id="subpage-title"
        label={t("pages.title")}
        value={title}
        onChange={(next) => {
          setTitle(next);
          setErrors({});
        }}
        required
        checked={checked}
        maxLength={120}
        errors={errors}
      />
      {templates.data && templates.data.length > 0 && (
        <Field>
          <div className={FIELD_HEAD}>
            <FieldLabel htmlFor="subpage-template" className="font-medium">
              {t("pages.template")}
            </FieldLabel>
          </div>
          <Select
            value={template}
            onValueChange={(next) => next && setTemplate(next)}
            items={items}
          >
            <SelectTrigger id="subpage-template" className={`w-full ${SELECT_CONTROL}`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Object.entries(items).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <FormError message={formError} />
    </ActionDialog>
  );
}
