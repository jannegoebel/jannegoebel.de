import type { Block } from "@jg/blocks/schema";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { errorCode } from "@/lib/api/api-error.ts";
import {
  createTemplateMutation,
  deleteTemplateMutation,
  updateTemplateMutation,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { Template } from "@/lib/api/internal/types.gen.ts";
import { applyIssues, useIssueText } from "@/lib/form/server-errors.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";
import { TEMPLATE_NAME_LIMIT, useOpenTemplate, useTemplates } from "./use-templates.ts";

/** A template by what the dialogs need of it. */
type TemplateRef = Pick<Template, "id" | "name">;

/** Asks for a template's name: one text, because only the dashboard shows it. */
function NameDialog({
  open,
  name,
  title,
  description,
  action,
  onClose,
  onName,
}: {
  open: boolean;
  /** What the field starts with. */
  name: string;
  title: string;
  description?: string;
  action: string;
  onClose: () => void;
  /** Throws what the API answers. */
  onName: (name: string) => Promise<void>;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const form = useForm({
    defaultValues: { name },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      setBusy(true);
      try {
        await onName(value.name.trim());
        formApi.reset();
      } catch (error) {
        if (!applyIssues(formApi, error, issueText)) setFormError(translateError(errorCode(error)));
      } finally {
        setBusy(false);
      }
    },
  });

  return (
    <ActionDialog
      open={open}
      onOpenChange={(next) => {
        if (next) return;
        form.reset();
        setFormError(null);
        onClose();
      }}
      title={title}
      description={description}
      action={action}
      busy={busy}
      onAction={() => void form.handleSubmit()}
    >
      <form.Field
        name="name"
        validators={{
          onSubmit: ({ value }) => (value.trim() ? undefined : t("templates.nameMissing")),
        }}
      >
        {(field) => (
          <TextField
            field={field}
            label={t("templates.name")}
            maxLength={TEMPLATE_NAME_LIMIT}
            autoComplete="off"
            autoFocus
          />
        )}
      </form.Field>
      <FormError message={formError} />
    </ActionDialog>
  );
}

/** "Create template": the name, then the empty template opens. */
export function CreateTemplateDialog({
  collectionId,
  open,
  onClose,
}: {
  collectionId: string;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { refresh } = useTemplates(collectionId);
  const openTemplate = useOpenTemplate(collectionId);
  const create = useMutation(createTemplateMutation());
  return (
    <NameDialog
      open={open}
      name=""
      title={t("templates.create")}
      action={t("templates.create")}
      onClose={onClose}
      onName={async (name) => {
        const { data } = await create.mutateAsync({
          path: { id: collectionId },
          body: { name, blocks: [] },
        });
        onClose();
        openTemplate(data.id);
        void refresh();
      }}
    />
  );
}

/** "Save as template": a copy of a subpage's blocks, as they are on the screen. */
export function SaveAsTemplateDialog({
  collectionId,
  title,
  blocks,
  open,
  onClose,
}: {
  collectionId: string;
  /** The page's title, which the name starts with. */
  title: string;
  blocks: Block[];
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { refresh } = useTemplates(collectionId);
  const openTemplate = useOpenTemplate(collectionId);
  const create = useMutation(createTemplateMutation());
  return (
    <NameDialog
      open={open}
      name={title.slice(0, TEMPLATE_NAME_LIMIT)}
      title={t("templates.saveAs")}
      description={t("templates.saveAsText", { count: blocks.length })}
      action={t("templates.saveAsAction")}
      onClose={onClose}
      onName={async (name) => {
        const { data } = await create.mutateAsync({
          path: { id: collectionId },
          body: { name, blocks },
        });
        onClose();
        void refresh();
        toast.success(t("templates.savedAs"), {
          action: { label: t("templates.open"), onClick: () => openTemplate(data.id) },
        });
      }}
    />
  );
}

/** "Rename": only the name; the blocks stay as they are saved. */
export function RenameTemplateDialog({
  collectionId,
  template,
  onClose,
  onDone,
}: {
  collectionId: string;
  /** The dialog is open while there is one. */
  template: TemplateRef | null;
  onClose: () => void;
  onDone?: (template: Template) => void;
}) {
  const { t } = useTranslation();
  const { latest, refresh } = useTemplates(collectionId);
  const update = useMutation(updateTemplateMutation());
  return (
    <NameDialog
      open={template !== null}
      name={template?.name ?? ""}
      title={t("templates.renameTitle")}
      action={t("templates.rename")}
      onClose={onClose}
      onName={async (name) => {
        if (!template) return;
        const { id, blocks } = await latest(template.id);
        const { data } = await update.mutateAsync({
          path: { id },
          body: { name, blocks },
        });
        await refresh();
        onClose();
        onDone?.(data);
      }}
    />
  );
}

/** "Delete": the subpages made from it stay. */
export function DeleteTemplateDialog({
  template,
  onClose,
  onDone,
}: {
  /** The dialog is open while there is one. */
  template: TemplateRef | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const remove = useMutation(deleteTemplateMutation());
  return (
    <ActionDialog
      open={template !== null}
      onOpenChange={(open) => !open && onClose()}
      title={t("templates.deleteQuestion", { name: template?.name })}
      description={t("templates.deleteText")}
      action={t("templates.delete")}
      destructive
      busy={remove.isPending}
      onAction={() =>
        template &&
        remove.mutate(
          { path: { id: template.id } },
          {
            onSuccess: () => {
              toast.success(t("templates.deleted", { name: template.name }));
              onDone();
            },
            onError: (failure) => {
              onClose();
              toast.error(translateError(errorCode(failure)));
            },
          },
        )
      }
    />
  );
}
