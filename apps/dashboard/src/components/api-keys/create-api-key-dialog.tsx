import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/_shadcn/ui/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/_shadcn/ui/dialog.tsx";
import { ActionDialog } from "@/components/account/action-dialog.tsx";
import { FormError } from "@/components/form/form-error.tsx";
import { TextField } from "@/components/form/text-field.tsx";
import { ApiError, errorCode } from "@/lib/api/api-error.ts";
import {
  createApiKeyMutation,
  listApiKeysQueryKey,
} from "@/lib/api/internal/@tanstack/react-query.gen.ts";
import type { NewApiKey } from "@/lib/api/internal/types.gen.ts";
import { applyIssues, useIssueText } from "@/lib/form/server-errors.ts";
import { useTranslateError } from "@/lib/i18n/translate-error.ts";

/** Asks for the name, then shows the key once; afterwards only its beginning is known. */
export function CreateApiKeyDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [created, setCreated] = useState<NewApiKey | null>(null);
  return (
    <>
      <NameDialog
        open={open && !created}
        onClose={onClose}
        onCreated={(next) => setCreated(next)}
      />
      <ShownDialog
        created={created}
        onDone={() => {
          setCreated(null);
          onClose();
        }}
      />
    </>
  );
}

function NameDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (created: NewApiKey) => void;
}) {
  const { t } = useTranslation();
  const translateError = useTranslateError();
  const issueText = useIssueText();
  const queryClient = useQueryClient();
  const [formError, setFormError] = useState<string | null>(null);
  const create = useMutation(createApiKeyMutation());

  const form = useForm({
    defaultValues: { name: "" },
    onSubmit: async ({ value, formApi }) => {
      setFormError(null);
      try {
        const { data } = await create.mutateAsync({ body: { name: value.name.trim() } });
        formApi.reset();
        onCreated(data);
        await queryClient.invalidateQueries({ queryKey: listApiKeysQueryKey() });
      } catch (error) {
        if (error instanceof ApiError && error.code === "api_key_name_taken") {
          formApi.setFieldMeta("name", (meta) => ({
            ...meta,
            errorMap: { ...meta.errorMap, onServer: translateError(error.code) },
          }));
        } else if (!applyIssues(formApi, error, issueText)) {
          setFormError(translateError(errorCode(error)));
        }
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
      title={t("apiKeys.createTitle")}
      description={t("apiKeys.createText")}
      action={t("apiKeys.createAction")}
      busy={create.isPending}
      onAction={() => void form.handleSubmit()}
    >
      <form.Field
        name="name"
        validators={{ onSubmit: ({ value }) => (value.trim() ? undefined : t("form.required")) }}
      >
        {(field) => (
          <TextField field={field} label={t("apiKeys.name")} autoComplete="off" autoFocus />
        )}
      </form.Field>
      <FormError message={formError} />
    </ActionDialog>
  );
}

/** The whole key, once. Closes only by "Done" or Escape, never by a click beside it. */
function ShownDialog({ created, onDone }: { created: NewApiKey | null; onDone: () => void }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  return (
    <Dialog
      open={created !== null}
      onOpenChange={(open) => !open && onDone()}
      disablePointerDismissal
    >
      <DialogContent showCloseButton={false} className="max-w-[min(28rem,calc(100%-2rem))]">
        <DialogHeader>
          <DialogTitle className="type-card-title">{t("apiKeys.shownTitle")}</DialogTitle>
          <DialogDescription>{t("apiKeys.shownText")}</DialogDescription>
        </DialogHeader>
        {created && (
          <div className="flex flex-col gap-1.5">
            <p className="font-medium" id="new-api-key-name">
              {created.apiKey.name}
            </p>
            <div className="flex items-start gap-1 bg-muted p-2">
              <code
                aria-labelledby="new-api-key-name"
                className="min-w-0 flex-1 text-muted-foreground wrap-anywhere"
                data-api-key
              >
                {created.key}
              </code>
              <Button
                variant="ghost"
                size="icon-sm"
                className="size-control-touch md:size-control-sm"
                aria-label={copied ? t("apiKeys.copied") : t("apiKeys.copy")}
                onClick={() => {
                  void navigator.clipboard.writeText(created.key).then(() => setCopied(true));
                }}
              >
                {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              </Button>
            </div>
            <p className="text-muted-foreground">{t("apiKeys.shownHint")}</p>
          </div>
        )}
        <DialogFooter>
          <Button onClick={onDone}>{t("apiKeys.done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
